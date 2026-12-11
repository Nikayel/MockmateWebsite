import { sessionFetch } from "@/lib/interview/session-fetch"
import { interviewerReactionSchema } from "@/lib/interview/reactions/contract"
import { interviewCompletionActionSchema } from "@/lib/interview/completion/contract"
import { requestsInterviewCompletion } from "@/lib/interview/completion/intent"
import {
  SPARRA_COMPOSER_ID,
  hasSparraPartner,
  partnerHandoffActionSchema,
} from "@/lib/interview/partner-handoff/contract"
import { captureLabCheckpoint, captureLabMessage } from "@/lib/bugfix/guided-lab/assessment/capture"
import {
  captureSessionRequest,
  type SessionRequestGuard,
} from "@/lib/interview/session-lifecycle/request"
import { createChatMessage } from "@/lib/interview/session-context/conversation"
import type { SessionContext } from "@/lib/interview/session-context/schema"
import { useEffect, useRef } from "react"
import { getWorkspacePrimaryCode } from "@/lib/workspace-execution/files"
import { isWorkspaceScenario } from "@/lib/workspace-execution/validators"
import type { Dispatch, SetStateAction } from "react"
import { toast } from "sonner"
import { extractTopicsFromMessage } from "@/lib/interview/topic-extraction"
import {
  REFUSAL_TITLES,
  isKnownRefusalCode,
  isPaceLimitCode,
  paceLimitMessage,
  upgradeResolves,
} from "@/lib/interview/refusal-copy"
import { trackUserMessage, trackAIMessage } from "@/lib/scoring/track-chat"
import {
  buildCodeChangeNote,
  snapshotChatCode,
  type ChatCodeSnapshot,
} from "@/lib/interview/code-change-note"
import { buildTimeContextNote } from "@/lib/interview/time-context-note"
import { trackEvent } from "@/lib/analytics"
import { reportFunnelEvent } from "@/lib/metrics/funnel-client"
import { computeElapsedSeconds } from "./useInterviewTimer"
import { getGuidedChatState } from "@/lib/stores/guided-lab-store"
import {
  readValidatedChatStream,
  VALIDATED_CHAT_STREAM_CONTENT_TYPE,
} from "@/lib/interview/chat/validated-response-stream"
import {
  buildGuestChatWallMessage,
  GUEST_CHAT_LIMIT_CODE,
  GUEST_TURNS_REMAINING_HEADER,
} from "@/lib/interview/guest-chat-limit"
import { openUpgradePrompt } from "@/lib/billing/upgrade-prompt-store"
import type { Scenario } from "@/lib/scenarios"
import type { BugfixEvidenceEvent } from "@/lib/bugfix"
import type { ChatMessage, WorkspaceContextFile } from "../_types"

/**
 * Fixed id shared by both "session complete" toasts so they never stack (a
 * later toast with the same id replaces the earlier one) and can be dismissed
 * the moment feedback generation starts.
 */
const SESSION_COMPLETE_TOAST_ID = "interview-session-complete"

/** Minimal structural shape of the voice controller used by the send flow. */
interface VoiceController {
  isRecording: boolean
  stopRecording: () => void
  resetTranscript: () => void
  clearSentTracker: () => void
}

interface ChatUserProfile {
  full_name?: string
  subscription_tier?: string
}

interface ChatApiResponse {
  generationId?: string
  feedbackAvailable?: boolean
  reaction?: unknown
  action?: unknown
  reply?: string | null
  provider?: string
  latencyMs?: number
  _debug?: Record<string, unknown>
  conversationEnded?: boolean
  endMessage?: string
  code?: unknown
  error?: unknown
  message?: unknown
}

export interface UseInterviewChatOptions extends SessionRequestGuard {
  sessionContext?: SessionContext
  // ---- live inputs read inside handleSendMessage ----
  chatInput: string
  interviewerInput: string
  chatMessages: ChatMessage[]
  interviewerMessages: ChatMessage[]
  interviewerVoice: VoiceController
  selectedScenario: Scenario | null
  code: string
  chatWorkspaceContext: WorkspaceContextFile[]
  recentNudgeTopics: string[]
  userAnsweredTopics: string[]
  testResults: unknown[]
  consoleLogs: unknown[]
  currentSessionId: string | null
  firebaseUser: { getIdToken: () => Promise<string> } | null
  guestId?: string | null
  onGuestTurnsRemainingChange?: (remaining: number | null) => void
  user: { id: string; email?: string; user_metadata?: { full_name?: string } } | null
  usageLimit: { used?: number } | null
  experienceLevel: string
  showPostInterviewDiscussion: boolean
  targetCompany: string | null
  /** Epoch ms when the interview clock started (useInterviewTimer), or null before it starts. */
  interviewStartTime: number | null

  // ---- state setters (page owns the state) ----
  setChatInput: Dispatch<SetStateAction<string>>
  setInterviewerInput: Dispatch<SetStateAction<string>>
  setChatMessages: Dispatch<SetStateAction<ChatMessage[]>>
  setInterviewerMessages: Dispatch<SetStateAction<ChatMessage[]>>
  setIsLoadingChat: (v: boolean) => void
  setIsLoadingInterviewer: (v: boolean) => void
  setRecentNudgeTopics: Dispatch<SetStateAction<string[]>>

  // ---- injected cross-cutting effects (other slices) ----
  updateTrackerOnMessage: (message: string, role: "user" | "interviewer") => void
  getInterviewerChatParams: () => Record<string, unknown>
  getEdgeCasesForInterviewer: () => { description: string; input: unknown }[]
  getCachedUserProfile: () => Promise<ChatUserProfile | null>
  recordBugfixEvidence: (
    event: Omit<BugfixEvidenceEvent, "timestamp"> & { timestamp?: number }
  ) => void
  classifyBugfixAIHelpKind: (message: string) => NonNullable<BugfixEvidenceEvent["aiHelpKind"]>
  proceedToFinalFeedback: (finalInterviewerMessages?: ChatMessage[]) => void
  onOpenSparra?: () => void
}

export interface UseInterviewChatReturn {
  handleSendMessage: (isInterviewer?: boolean, messageOverride?: string) => Promise<void>
  handleAutoSend: (isInterviewer: boolean, transcript: string) => Promise<void>
}

/**
 * Short or ambiguous signals that only conclude the session when they are the
 * entire message. A substring match misfires on ordinary debrief prose: "I could
 * have done better on edge cases" or "all good on the loop, but recursion tripped
 * me up" must NOT end the session.
 */
const WHOLE_MESSAGE_CONCLUSION_SIGNALS = ["done", "all good", "i'm good", "im good"]

/**
 * Single-word signals matched on word boundaries so a real request ("let's
 * conclude") ends the session while "concluded" / "conclusion" inside reflective
 * prose does not.
 */
const WORD_CONCLUSION_SIGNALS = ["conclude"]

/**
 * Unambiguous multi-word phrases that conclude the session wherever they appear
 * in the message.
 */
const PHRASE_CONCLUSION_SIGNALS = [
  "no thanks",
  "no thank",
  "no, thanks",
  "i'm done",
  "im done",
  "end session",
  "that's all",
  "thats all",
  "nothing else",
  "no questions",
  "let's wrap",
  "lets wrap",
]

/**
 * True when the candidate's message asks to end the session. Short or ambiguous
 * signals require a whole-message or word-boundary match so a passing mention in
 * a debrief does not prematurely conclude it; unambiguous multi-word phrases
 * still match anywhere (EDGE-16).
 */
export function isSessionConclusionMessage(message: string): boolean {
  const normalized = message.toLowerCase().trim()
  // Strip surrounding punctuation so "Done." and "all good!" still count as exact.
  const core = normalized.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
  if (WHOLE_MESSAGE_CONCLUSION_SIGNALS.includes(core)) return true
  if (WORD_CONCLUSION_SIGNALS.some((signal) => new RegExp(`\\b${signal}\\b`).test(normalized))) {
    return true
  }
  return PHRASE_CONCLUSION_SIGNALS.some((signal) => normalized.includes(signal))
}

// =============================================================================
// Chat error presentation
// =============================================================================
// lib/quota-enforcement.ts already does the hard part: it returns a machine
// readable `code` and a message written for the person reading it ("You've used
// all 8 free sessions for this month. Upgrade to Pro for 100 sessions per
// month, a personalized roadmap, and spaced repetition."). The chat hook then threw the
// code away and rendered every failure as a red toast titled "Rate limit
// reached", with no link anywhere.
//
// That toast fired at the exact moment a user is most willing to pay, and told
// them they had done something wrong. It also only fired on 429, so the 403
// codes (free trial exhausted, subscription lapsed, Pro-only feature) produced
// no toast at all.

// The titles and the upgrade-resolves set now live in lib/interview/refusal-copy.ts,
// shared with the post-interview feedback toast. This file used to own its own
// copy, and it was already missing DAILY_BUDGET_EXCEEDED: that refusal fell
// through to the plain-429 branch and was titled "Too many requests", telling a
// user who had spent their daily AI allowance that they were clicking too fast.

export interface ChatErrorToast {
  title: string
  description: string
  /** True when the toast should carry a link to the upgrade page. */
  showUpgradeAction: boolean
  /** True when sending the same message again could plausibly work. */
  canRetry: boolean
}

/**
 * Turns a failed /api/chat response into the toast the candidate should see.
 *
 * Always returns one. It used to return null for unlabelled failures, on the reasoning that
 * "the message already lands in the transcript" — but what landed there was the raw error
 * body wearing the interviewer's face. A candidate on the free tier watched the interviewer
 * say "Token limit exceeded. 5,000 tokens/minute for free tier." mid-question. Those bubbles
 * are also counted as interviewer dialogue by the feedback scorer and replayed to the model
 * as prior conversation, so it read its own error text as something it had said.
 *
 * The transcript no longer carries system failures at all, which makes this the only channel
 * that reaches the candidate. Returning null here would leave them staring at nothing.
 *
 * Pure and exported so the mapping can be tested without a rendered chat.
 */
export function buildChatErrorToast(
  status: number,
  data:
    | { code?: unknown; message?: unknown; error?: unknown; tier?: unknown; retryAfter?: unknown }
    | null
    | undefined
): ChatErrorToast {
  const code = typeof data?.code === "string" ? data.code : undefined
  const message = typeof data?.message === "string" ? data.message : undefined
  const error = typeof data?.error === "string" ? data.error : undefined

  // The per-minute cap clears in seconds; on the free plan, Pro also lifts it.
  if (isPaceLimitCode(code)) {
    return {
      title: REFUSAL_TITLES[code!] ?? "The interviewer needs a moment",
      description: paceLimitMessage(data?.tier, data?.retryAfter),
      showUpgradeAction: upgradeResolves(code, data?.tier),
      canRetry: true,
    }
  }

  // Anything the entitlement layer labelled gets its real message surfaced.
  if (isKnownRefusalCode(code)) {
    return {
      title: REFUSAL_TITLES[code] ?? "We couldn't continue",
      description: message ?? error ?? "Please try again in a moment.",
      showUpgradeAction: upgradeResolves(code, data?.tier),
      // A refusal is a decision, not a hiccup. Retrying it just repeats the refusal.
      canRetry: false,
    }
  }

  // Unlabelled 429s are ordinary request-rate throttling, which really is a
  // "slow down" and really does resolve on its own.
  if (status === 429) {
    return {
      title: "Too many requests",
      description: message ?? error ?? "Give it a few seconds and try again.",
      showUpgradeAction: false,
      canRetry: true,
    }
  }

  // Everything else is a transport or server failure. The candidate's message is back in
  // the composer, so say so rather than leaving them wondering whether it was sent.
  return {
    title: "The interviewer couldn't respond",
    description:
      message ??
      error ??
      "Something went wrong on our side. Your message is back in the box, so you can send it again.",
    showUpgradeAction: false,
    canRetry: status >= 500 || status === 0,
  }
}

/**
 * Owns the interview chat-send flow: `handleSendMessage` (interviewer + partner
 * chat, POST /api/chat) and the voice `handleAutoSend`. Lifted verbatim from the
 * inline implementation in `app/interview/page.tsx`; behavior — request body
 * (incl. the interviewer-only phase/tracker params spread), state writes,
 * side-effect order, error/conclusion branches, and retry — is preserved exactly.
 * Message/input/topic state stays in the page (injected setters); cross-cutting
 * effects owned by other slices are injected as callbacks.
 */
export function useInterviewChat(opts: UseInterviewChatOptions): UseInterviewChatReturn {
  const controllers = useRef(new Set<AbortController>())
  useEffect(() => {
    const active = controllers.current
    if (opts.paused) active.forEach((controller) => controller.abort())
    return () => active.forEach((controller) => controller.abort())
  }, [opts.paused, opts.currentSessionId])

  /** Whether a send is already in flight, per conversation lane. See handleSendMessage. */
  const sendInFlightRef = useRef({ interviewer: false, partner: false })
  /**
   * Code as of each lane's last successful send, keyed to the scenario so a
   * scenario switch cannot diff against the previous scenario's files. Used to
   * tell the model when the candidate edited code between messages - it gets the
   * full current code every turn but has no other way to know what changed.
   */
  const lastSentCodeRef = useRef<{
    scenarioId: string | undefined
    lanes: { interviewer: ChatCodeSnapshot | null; partner: ChatCodeSnapshot | null }
  }>({ scenarioId: undefined, lanes: { interviewer: null, partner: null } })
  // Tracks server-reported remaining guest AI turns for the active session so
  // once exhausted we render the signup prompt without an extra round-trip.
  const guestTurnsRemainingRef = useRef<number | null>(null)
  const onGuestTurnsChangeRef = useRef(opts.onGuestTurnsRemainingChange)
  onGuestTurnsChangeRef.current = opts.onGuestTurnsRemainingChange
  useEffect(() => {
    guestTurnsRemainingRef.current = null
    onGuestTurnsChangeRef.current?.(null)
  }, [opts.currentSessionId])
  const {
    chatInput,
    interviewerInput,
    chatMessages,
    interviewerMessages,
    interviewerVoice,
    selectedScenario,
    code,
    chatWorkspaceContext,
    recentNudgeTopics,
    userAnsweredTopics,
    testResults,
    consoleLogs,
    currentSessionId,
    firebaseUser,
    user,
    usageLimit,
    experienceLevel,
    showPostInterviewDiscussion,
    targetCompany,
    interviewStartTime,
    setChatInput,
    setInterviewerInput,
    setChatMessages,
    setInterviewerMessages,
    setIsLoadingChat,
    setIsLoadingInterviewer,
    setRecentNudgeTopics,
    updateTrackerOnMessage,
    getInterviewerChatParams,
    getEdgeCasesForInterviewer,
    getCachedUserProfile,
    recordBugfixEvidence,
    classifyBugfixAIHelpKind,
    proceedToFinalFeedback,
  } = opts

  const handleSendMessage = async (isInterviewer = false, messageOverride?: string) => {
    const input = messageOverride ?? (isInterviewer ? interviewerInput : chatInput)
    const setInput = isInterviewer ? setInterviewerInput : setChatInput
    const messages = isInterviewer ? interviewerMessages : chatMessages
    if (opts.paused || opts.isActive?.() === false) return
    const isCurrent = captureSessionRequest(opts)
    const setMessages = isInterviewer ? setInterviewerMessages : setChatMessages
    const setLoading = isInterviewer ? setIsLoadingInterviewer : setIsLoadingChat

    const userMessage = input.trim()

    if (userMessage) {
      let streamingResponseId: string | null = null
      // One send at a time per lane. The UI disables the composer while a reply is pending,
      // but the voice path does not go through the UI: onUtteranceEnd calls handleAutoSend,
      // which calls straight in here past every `disabled` attribute. Two concurrent
      // /api/chat calls followed, and a free user only gets two concurrency slots, so the
      // second was refused outright. Whichever finished first also cleared the loading flag
      // and unlocked the composer while the other was still running.
      //
      // A ref rather than the isLoadingInterviewer state: this has to be a real check-and-set,
      // and a React state read inside an async handler is neither current nor atomic.
      const lane = isInterviewer ? "interviewer" : "partner"
      if (sendInFlightRef.current[lane]) return
      sendInFlightRef.current[lane] = true
      const controller = new AbortController()
      controllers.current.add(controller)

      const newUserMessage: ChatMessage = createChatMessage("user", userMessage)
      if (selectedScenario?.type === "bugfix") {
        captureLabCheckpoint(selectedScenario.id, opts.sessionContext?.files ?? [])
        captureLabMessage(selectedScenario.id, "candidate", lane, userMessage)
      }
      setMessages((prev) => [...prev, newUserMessage])
      setLoading(true)

      // Reset voice state first so late WS/onTranscript callbacks don't repopulate input.
      // Null for the partner panel, which is text only: reaching for the
      // interviewer's recorder here would wipe a transcript the candidate was
      // still dictating every time they sent a message to the partner.
      const voice = isInterviewer ? interviewerVoice : null
      if (voice?.isRecording) {
        voice.stopRecording()
      }
      voice?.resetTranscript()
      voice?.clearSentTracker()

      setInput("")
      // Deferred clear wins over any in-flight onTranscript from queued WebSocket messages
      const clearInput = setInput
      setTimeout(() => clearInput(""), 0)

      /**
       * Undo the optimistic send and hand the message back to the candidate.
       *
       * Our failures do not belong in the transcript. The raw error body used to be appended
       * as a `type: "ai"` bubble, so the interviewer appeared to say "Token limit exceeded.
       * 5,000 tokens/minute for free tier." mid-question; the feedback scorer counts those
       * bubbles as interviewer dialogue, and they are replayed to the model as prior turns.
       *
       * The candidate's own message goes too, by identity rather than by position so a
       * proactive nudge landing in between cannot make this remove the wrong one. A message
       * that never reached the interviewer did not happen, and leaving it there would show
       * it twice as soon as they resend.
       */
      const reportSendFailure = (
        status: number,
        data: { code?: unknown; message?: unknown; error?: unknown } | null | undefined,
        failed: ChatMessage
      ) => {
        setMessages((prev) => prev.filter((message) => message !== failed))
        setInput(failed.message)

        const errorToast = buildChatErrorToast(status, data)
        // A limit Pro lifts gets the one shared upgrade popup, over the round, not a toast.
        if (errorToast.showUpgradeAction) {
          openUpgradePrompt({
            source: "chat-limit",
            code: typeof data?.code === "string" ? data.code : undefined,
            title: errorToast.title,
            description: errorToast.description,
          })
          return
        }
        toast.error(errorToast.title, {
          description: errorToast.description,
          duration: 6000,
          action: errorToast.canRetry
            ? {
                label: "Retry",
                onClick: () => handleSendMessage(isInterviewer, failed.message),
              }
            : undefined,
        })
      }

      // Track user message for conversation context (phase tracking)
      if (isInterviewer) {
        updateTrackerOnMessage(userMessage, "user")
      }

      if (!isInterviewer && selectedScenario?.type === "bugfix") {
        recordBugfixEvidence({
          type: "ai_help_requested",
          aiHelpKind: classifyBugfixAIHelpKind(userMessage),
          text: userMessage.slice(0, 240),
        })
      }

      // Track user message for scoring (fire-and-forget)
      if (currentSessionId && firebaseUser) {
        firebaseUser
          .getIdToken()
          .then((token) => {
            trackUserMessage(
              currentSessionId,
              userMessage,
              isInterviewer ? "interviewer" : "partner",
              token
            )
          })
          .catch(() => {}) // Silently ignore tracking errors
      }

      // Check if user wants to end the session
      const isEndingSession = isSessionConclusionMessage(userMessage)

      try {
        // Get user profile for context
        const userProfile = await getCachedUserProfile()

        // Extract name for personalization
        const userName =
          user?.user_metadata?.full_name ||
          userProfile?.full_name ||
          user?.email?.split("@")[0] ||
          ""

        // Add post-interview context if in that phase
        let additionalContext = ""
        if (showPostInterviewDiscussion && isInterviewer) {
          additionalContext =
            "\n\n[POST-INTERVIEW DISCUSSION: The candidate chooses View feedback when ready. The application handles explicit requests to close the interview or open scoring. Technical answers, confusion about the problem, and having no more questions do not authorize closing. Leave this discussion open; mention View feedback if useful.]"
        }

        // Flag code edits made since this lane's previous message. `messages` is
        // the pre-append transcript, so an empty array means a fresh chat (or a
        // session reset): record the snapshot but say nothing.
        if (lastSentCodeRef.current.scenarioId !== selectedScenario?.id) {
          lastSentCodeRef.current = {
            scenarioId: selectedScenario?.id,
            lanes: { interviewer: null, partner: null },
          }
        }
        const codeSnapshot = snapshotChatCode(code, chatWorkspaceContext)
        if (messages.length > 0) {
          additionalContext += buildCodeChangeNote(
            lastSentCodeRef.current.lanes[lane],
            codeSnapshot
          )
        }

        // Interviewer sends also carry the elapsed-time note (same carrier as the
        // code note) so the model can follow its PACING rule.
        if (isInterviewer && interviewStartTime != null) {
          additionalContext += buildTimeContextNote(
            computeElapsedSeconds(interviewStartTime, Date.now()),
            selectedScenario?.estimatedTime
          )
        }

        const appendGuestChatWall = (exhausted: boolean) => {
          trackEvent("guest_chat_walled", {
            scenario_id: selectedScenario?.id,
            exhausted,
          })
          reportFunnelEvent("guest_chat_walled")
          setMessages((prev) => [
            ...prev,
            {
              type: "ai",
              candidateMessage: userMessage,
              message: buildGuestChatWallMessage({ exhausted }),
            },
          ])
        }

        // Guests get a small server-enforced trial allowance of AI interviewer
        // replies on their active guest session before hitting the signup wall.
        const authHeaders: Record<string, string> = {}
        if (!firebaseUser) {
          if (!opts.guestId || !currentSessionId) {
            appendGuestChatWall(false)
            return
          }
          if (guestTurnsRemainingRef.current !== null && guestTurnsRemainingRef.current <= 0) {
            appendGuestChatWall(true)
            return
          }
          authHeaders["X-Guest-Id"] = opts.guestId
        } else {
          const idToken = await firebaseUser.getIdToken()
          if (!isCurrent()) return
          authHeaders.Authorization = `Bearer ${idToken}`
        }

        const response = await sessionFetch("/api/chat", {
          signal: controller.signal,
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({
            candidateMessage: userMessage,
            message:
              `[CANDIDATE to=${isInterviewer ? "interviewer" : "partner"}; id=${newUserMessage.id}; at=${new Date(newUserMessage.timestamp!).toISOString()}]\n` +
              userMessage +
              additionalContext,
            context: messages,
            sessionContext: opts.sessionContext,
            role: isInterviewer ? "interviewer" : "partner",
            responseMode: isInterviewer ? "validated-stream" : "json",
            partnerAvailable:
              hasSparraPartner(selectedScenario?.type) &&
              !showPostInterviewDiscussion &&
              Boolean(opts.onOpenSparra),
            // Stamps every chat turn's usage_events row with the interview
            // session, so the admin per-session cost rows include chat spend.
            // Without it the monthly total accumulated while every session
            // row read $0.0000.
            sessionId: currentSessionId ?? undefined,
            ownerId: opts.ownerId,
            userContext: userProfile
              ? {
                  email: user?.email,
                  full_name: userName,
                  subscription_tier: userProfile.subscription_tier,
                  sessions_used: usageLimit?.used || 0,
                  skill_level: experienceLevel,
                }
              : { skill_level: experienceLevel },
            workspaceContext: chatWorkspaceContext,
            currentCode:
              selectedScenario && isWorkspaceScenario(selectedScenario)
                ? getWorkspacePrimaryCode(selectedScenario, chatWorkspaceContext)
                : code,
            scenarioTitle: selectedScenario?.title,
            scenarioId: selectedScenario?.id,
            scenarioType: selectedScenario?.type,
            guidedLab: getGuidedChatState(selectedScenario?.id),
            scenarioCompany: targetCompany, // Target company for RAG context
            isProactive: false,
            isPostInterview: showPostInterviewDiscussion,
            isEndingSession: isEndingSession,
            edgeCases: isInterviewer ? getEdgeCasesForInterviewer() : undefined,
            // Pass recent topics to prevent repetitive questions
            recentNudgeTopics: isInterviewer ? recentNudgeTopics : undefined,
            // Pass topics the user has already answered to prevent re-asking
            userAnsweredTopics: isInterviewer ? userAnsweredTopics : undefined,
            // Pass test results and console logs for interviewer awareness
            testResults,
            consoleLogs,
            // Phase-aware interview tracking (only for interviewer)
            ...(isInterviewer ? getInterviewerChatParams() : {}),
          }),
        })

        if (!isCurrent()) return
        if (!response.ok) {
          const data = (await response.json().catch(() => null)) as ChatApiResponse | null
          if (!firebaseUser && response.status === 403 && data?.code === GUEST_CHAT_LIMIT_CODE) {
            guestTurnsRemainingRef.current = 0
            opts.onGuestTurnsRemainingChange?.(0)
            appendGuestChatWall(true)
            return
          }
          console.warn("[API] Request failed:", response.status, response.url, data)
          // Deliberately NOT appended to the transcript. The raw error body used to be
          // pushed in as a `type: "ai"` message, which made the interviewer appear to say
          // "Token limit exceeded. 5,000 tokens/minute for free tier." mid-question. Those
          // bubbles were also scored as interviewer dialogue and replayed to the model as
          // prior turns. The toast is the channel for our failures; the transcript is for
          // the interview.
          reportSendFailure(response.status, data, newUserMessage)
          return
        }

        if (!firebaseUser) {
          const remainingHeader = response.headers.get(GUEST_TURNS_REMAINING_HEADER)
          if (remainingHeader !== null) {
            const parsed = Number.parseInt(remainingHeader, 10)
            if (Number.isFinite(parsed) && parsed >= 0) {
              guestTurnsRemainingRef.current = parsed
              opts.onGuestTurnsRemainingChange?.(parsed)
            }
          }
        }

        let data: ChatApiResponse
        let replyAlreadyRendered = false
        if (
          isInterviewer &&
          response.headers.get("content-type")?.includes(VALIDATED_CHAT_STREAM_CONTENT_TYPE)
        ) {
          let revealedReply = ""
          let hasStartedRevealing = false
          streamingResponseId = `interviewer-stream-${Date.now()}-${Math.random().toString(36).slice(2)}`

          const streamResponse = await readValidatedChatStream(response, (delta) => {
            if (!isCurrent()) return
            revealedReply += delta

            if (!hasStartedRevealing) {
              hasStartedRevealing = true
              setMessages((previous) => [
                ...previous,
                {
                  ...createChatMessage("ai", revealedReply),
                  id: streamingResponseId!,
                  isStreaming: true,
                },
              ])
              return
            }

            setMessages((previous) =>
              previous.map((chatMessage) =>
                chatMessage.id === streamingResponseId
                  ? { ...chatMessage, message: revealedReply }
                  : chatMessage
              )
            )
          })

          if (!isCurrent()) return
          data = streamResponse
          if (hasStartedRevealing) {
            setMessages((previous) =>
              previous.map((chatMessage) =>
                chatMessage.id === streamingResponseId
                  ? {
                      ...chatMessage,
                      ...(streamResponse.generationId
                        ? {
                            id: streamResponse.generationId,
                            generationId: streamResponse.generationId,
                            feedbackAvailable: streamResponse.feedbackAvailable !== false,
                          }
                        : {}),
                      message: streamResponse.reply,
                      isStreaming: false,
                    }
                  : chatMessage
              )
            )
            replyAlreadyRendered = true
          }
        } else {
          data = (await response.json()) as ChatApiResponse
        }

        if (!isCurrent()) return
        // Local receipts do not show the code to a model; retain its previous
        // snapshot so the next substantive turn still carries the edit note.
        // Failed sends likewise retain the note for retry.
        if (data.provider !== "local" || data.reaction !== "acknowledged") {
          lastSentCodeRef.current.lanes[lane] = codeSnapshot
        }

        // Check if conversation has ended (AI already said goodbye)
        if (data.conversationEnded) {
          // Show end session prompt instead of continuing conversation
          toast.info(
            data.endMessage ||
              "Session complete! Click 'See Full Interview Score' to see your results.",
            {
              id: SESSION_COMPLETE_TOAST_ID,
              duration: 5000,
              action: {
                label: "See Full Interview Score",
                onClick: () => {
                  toast.dismiss(SESSION_COMPLETE_TOAST_ID)
                  proceedToFinalFeedback()
                },
              },
            }
          )
          // Don't add any message - just prompt to end
          return
        }

        if (
          isInterviewer &&
          !data.reply &&
          interviewerReactionSchema.safeParse(data.reaction).success
        ) {
          setMessages((previous) =>
            previous.map((message) =>
              message.id === newUserMessage.id ? { ...message, reaction: "acknowledged" } : message
            )
          )
          return
        }

        const reply = data.reply
        if (reply) {
          const aiMessage = createChatMessage("ai", reply, data)
          if (selectedScenario?.type === "bugfix")
            captureLabMessage(
              selectedScenario.id,
              isInterviewer ? "interviewer" : "ai_partner",
              lane,
              reply
            )
          if (!replyAlreadyRendered) {
            setMessages((prev) => [...prev, aiMessage])
          }

          if (
            isInterviewer &&
            !showPostInterviewDiscussion &&
            hasSparraPartner(selectedScenario?.type) &&
            partnerHandoffActionSchema.safeParse(data.action).success &&
            opts.onOpenSparra
          ) {
            setChatInput((draft) => (draft.trim() ? draft : userMessage))
            opts.onOpenSparra()
            requestAnimationFrame(() => {
              if (isCurrent())
                document.getElementById(SPARRA_COMPOSER_ID)?.focus({ preventScroll: true })
            })
          }

          // Track topics from interviewer messages to avoid repetitive questions
          if (isInterviewer) {
            const newTopics = extractTopicsFromMessage(reply)
            if (newTopics.length > 0) {
              setRecentNudgeTopics((prev) => {
                const updated = [...prev, ...newTopics]
                // Keep only last 10 topics to avoid memory bloat
                return updated.slice(-10)
              })
            }
            // Track interviewer response for conversation context (phase tracking)
            updateTrackerOnMessage(reply, "interviewer")
          }

          // Track AI response for scoring (fire-and-forget)
          if (currentSessionId && firebaseUser) {
            firebaseUser
              .getIdToken()
              .then((token) => {
                trackAIMessage(
                  currentSessionId,
                  reply,
                  isInterviewer ? "interviewer" : "partner",
                  token
                )
              })
              .catch(() => {}) // Silently ignore tracking errors
          }

          // For system design interviews, store design notes when session ends
          const isSystemDesign = selectedScenario?.type === "system-design"
          if (isSystemDesign && isEndingSession && selectedScenario?.id && user) {
            // Store design notes (even if empty - chat-only submission)
            sessionFetch("/api/rag", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "store-solution",
                userId: user.id,
                problemId: selectedScenario.id,
                problemTitle: selectedScenario.title,
                solutionCode: code.trim() || "// Design discussion completed via chat",
                language: "notes",
                passed: true, // System design has no tests
                score: 0, // Will be calculated by feedback system
                problemType: "system-design",
              }),
            }).catch((err) => {
              console.error("System design solution storage error (non-blocking):", err)
            })
          }
          if (
            isInterviewer &&
            showPostInterviewDiscussion &&
            requestsInterviewCompletion(userMessage) &&
            interviewCompletionActionSchema.safeParse(data.action).success
          ) {
            toast.info(reply, { id: SESSION_COMPLETE_TOAST_ID, duration: 6000 })
            // Feedback starts in this send's closure, before React can render
            // the final exchange into the feedback hook's options.
            proceedToFinalFeedback([...messages, newUserMessage, aiMessage])
          }
        } else {
          // A 200 with no reply is still our failure, not something the interviewer said.
          reportSendFailure(response.status, data, newUserMessage)
        }
      } catch (error) {
        if (controller.signal.aborted || !isCurrent()) return
        console.error("Chat error:", error)
        if (streamingResponseId) {
          setMessages((previous) =>
            previous.filter((chatMessage) => chatMessage.id !== streamingResponseId)
          )
        }
        // Status 0 means the request never got an answer at all. buildChatErrorToast treats
        // that as retryable, which is right: a dropped connection usually is.
        reportSendFailure(0, null, newUserMessage)
      } finally {
        if ((controller.signal.aborted || !isCurrent()) && streamingResponseId) {
          setMessages((previous) =>
            previous.filter((message) => message.id !== streamingResponseId)
          )
        }
        controllers.current.delete(controller)
        setLoading(false)
        sendInFlightRef.current[lane] = false
      }
    }
  }

  // Auto-send handler for voice input - called when user pauses speaking
  const handleAutoSend = async (isInterviewer: boolean, transcript: string) => {
    const setInput = isInterviewer ? setInterviewerInput : setChatInput
    // Only the interviewer panel records, so only it can auto-send from voice.
    const voice = isInterviewer ? interviewerVoice : null

    // Update input with final transcript
    const userMessage = transcript.trim()
    if (!userMessage) return

    setInput(userMessage)

    // Stop recording
    if (voice?.isRecording) {
      voice.stopRecording()
    }

    // Send the message
    await handleSendMessage(isInterviewer, userMessage)
  }

  return { handleSendMessage, handleAutoSend }
}
