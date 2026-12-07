import { sessionFetch } from "@/lib/interview/session-fetch"
import { getGuidedAttemptProgress } from "@/lib/stores/guided-lab-store"
import { buildConversationTimeline } from "@/lib/interview/session-context/conversation"
import type { SessionContext } from "@/lib/interview/session-context/schema"
import { useRef } from "react"
import { executionSourceRevision } from "@/lib/workspace-execution/source-revision"
import { getWorkspacePrimaryCode } from "@/lib/workspace-execution/files"
import { isWorkspaceScenario } from "@/lib/workspace-execution/validators"
import { calculateFeedbackTestMetrics } from "@/lib/feedback/test-result-metrics"
import type { Dispatch, SetStateAction } from "react"
import { toast } from "sonner"
import type { User } from "@/lib/types"
import { markSessionEvaluating, updateInterviewSession } from "@/lib/firestore-helpers"
import { trackEvent } from "@/lib/analytics"
import { markFreeTrialUsed, saveGuestSessionData } from "@/lib/guest-session"
import { analyzeCodeEfficiency } from "@/lib/interview"
import type { Scenario } from "@/lib/scenarios"
import type { ConversationTracker } from "@/lib/interview/interview-phases"
import type { useStreamingFeedback } from "@/lib/hooks/use-streaming-feedback"
import type { BugfixEvidenceEvent } from "@/lib/bugfix"
import { rememberRoundFinished } from "@/components/interview/debugging-path-storage"
import type { FeedbackFallbackRequest } from "./useFeedbackStreaming"
import type {
  ChatMessage,
  ConsoleLogEntry,
  TestResult,
  TestSummary,
  WorkspaceContextFile,
} from "../_types"
import type { TrackSessionCompletionParams } from "./useInterviewMetrics"

type ScoreBreakdown = {
  understandingScore?: number
  problemSolvingScore?: number
  codeQualityScore?: number
  communicationScore?: number
} | null

type StructuredFeedback = {
  whatWorked?: string[]
  fixNext?: string[]
  actionPlan?: string[]
  tldr?: string
} | null

type StreamingFeedbackController = ReturnType<typeof useStreamingFeedback>

interface RoadmapWithId {
  id: string
}

export interface UseInterviewFeedbackOptions {
  sessionContext?: SessionContext
  // Auth / entitlement
  user: User | null
  isGuestMode: boolean
  guestId: string | null

  // Page state reads
  selectedScenario: Scenario | null
  code: string
  selectedLanguage: string
  elapsedTime: number
  chatMessages: ChatMessage[]
  interviewerMessages: ChatMessage[]
  testResults: TestResult[]
  testSummary: TestSummary
  workspaceContext: WorkspaceContextFile[]
  activeWorkspacePath: string | null
  consoleLogs: ConsoleLogEntry[]
  conversationTracker: ConversationTracker
  revealedHints: number
  revealedHintIndices: Set<number>
  revealedAIHintIndices: Set<number>
  isFromRoadmap: boolean
  activeRoadmap: RoadmapWithId | null
  currentSessionId: string | null
  // Streaming feedback (injected — do not import the hook at runtime)
  streamingFeedback: StreamingFeedbackController

  // Page state setters
  setScoreBreakdown: Dispatch<SetStateAction<ScoreBreakdown>>
  setPerformanceScore: Dispatch<SetStateAction<number | null>>
  setTechnicalScore: Dispatch<SetStateAction<number | null>>
  setComprehensiveFeedback: Dispatch<SetStateAction<string>>
  setStructuredFeedback: Dispatch<SetStateAction<StructuredFeedback>>
  setIsGeneratingFeedback: Dispatch<SetStateAction<boolean>>
  setShowFeedback: Dispatch<SetStateAction<boolean>>
  setShowPostInterviewDiscussion: Dispatch<SetStateAction<boolean>>
  setShowSignupPrompt: Dispatch<SetStateAction<boolean>>

  // Injected cross-cutting effects / helpers
  buildBugfixEvidencePayload: () => BugfixEvidenceEvent[]
  getBugfixExpectedTouchedFiles: (scenario?: Scenario | null) => string[]
  getCurrentInterviewPhase: () => string
  trackSessionCompletion: (params: TrackSessionCompletionParams) => Promise<void>
  markQuestionCompleted: (scenarioId: string, score?: number, timeSpentMinutes?: number) => void
  addActualTime: (minutes: number) => void

  // Streaming-feedback plumbing (injected from useFeedbackStreaming)
  applyFallbackFeedback: (request: FeedbackFallbackRequest) => Promise<void>
  lastFeedbackRequestRef: React.MutableRefObject<FeedbackFallbackRequest | null>
}

export interface UseInterviewFeedbackResult {
  proceedToFinalFeedback: (finalInterviewerMessages?: ChatMessage[]) => Promise<void>
}

/**
 * Owns the deferred final-feedback submission (`proceedToFinalFeedback`) lifted
 * from `app/interview/page.tsx`. Guest submissions since diverge on purpose:
 * the score never enters page state or analytics payloads (it is what the
 * post-trial sign-in is traded for), and the feedback request is staged in
 * `lastFeedbackRequestRef` instead of streamed, for the sign-in handler to
 * run after migration. The signed-in contract is unchanged.
 * The streaming-feedback effect + fallback-scoring path live in `useFeedbackStreaming`
 * (`applyFallbackFeedback` + `lastFeedbackRequestRef` injected via opts); the
 * post-interview discussion kickoff lives in `usePostInterviewDiscussion`.
 * Widely-shared state stays in the page (injected setters); `streamingFeedback`,
 * metrics trackers, and tracker helpers are injected via opts.
 */
export function useInterviewFeedback(
  opts: UseInterviewFeedbackOptions
): UseInterviewFeedbackResult {
  // Guards proceedToFinalFeedback against re-entrant invocations (a double-click
  // on "See Full Interview Score" or a click through a stacked session-complete
  // toast) so the one-time completion writes fire exactly once. Reset in the
  // finally below so a retry after a genuine failure still works.
  const isGeneratingFeedbackRef = useRef(false)

  const proceedToFinalFeedback = async (finalInterviewerMessages = opts.interviewerMessages) => {
    const bugfixEvidencePayload = opts.buildBugfixEvidencePayload()
    const bugfixExpectedTouchedFiles = opts.getBugfixExpectedTouchedFiles()

    // Re-entrancy guard: bail if a submission is already in flight so
    // markSessionEvaluating / updateInterviewSession / trackSessionCompletion /
    // addActualTime never run twice (double completion write + double-counted
    // roadmap time). Set before the first await; cleared in the finally.
    if (isGeneratingFeedbackRef.current) return
    isGeneratingFeedbackRef.current = true

    opts.setShowPostInterviewDiscussion(false)
    opts.setIsGeneratingFeedback(true)
    opts.setShowFeedback(true)

    // CRITICAL: Mark session as evaluating FIRST, before generating feedback
    // This ensures if user navigates away, the session shows as "evaluating" not "in progress"
    if (opts.currentSessionId && opts.user) {
      try {
        await markSessionEvaluating(opts.currentSessionId, {
          code: opts.code,
          language: opts.selectedLanguage,
          elapsedTime: opts.elapsedTime,
          chatMessages: opts.chatMessages,
          interviewerMessages: finalInterviewerMessages,
          testResults: opts.testResults,
          testSummary: opts.testSummary,
          isPostInterviewDiscussion: true,
          workspaceContext: opts.workspaceContext,
          activeWorkspacePath: opts.activeWorkspacePath,
          consoleLogs: opts.consoleLogs,
          bugfixEvidenceEvents: bugfixEvidencePayload,
        })
      } catch (markError) {
        console.error("Failed to mark session as evaluating:", markError)
        // Continue anyway - feedback generation should still proceed
      }
    }

    // Now generate feedback - includes ALL conversation including post-interview discussion
    try {
      if (!opts.selectedScenario) {
        opts.setIsGeneratingFeedback(false)
        return
      }
      // Guests have no completion list, so the debugging path remembers finished rounds itself.
      if (
        opts.selectedScenario.type === "bugfix" ||
        opts.selectedScenario.type === "add-functionality"
      ) {
        rememberRoundFinished(opts.selectedScenario.id)
      }

      const partnerMessagesSent = opts.chatMessages.filter((msg) => msg.type === "user").length
      const partnerMessagesReceived = opts.chatMessages.filter((msg) => msg.type === "ai").length
      const interviewerUserMessages = finalInterviewerMessages.filter((msg) => msg.type === "user")
      const interviewerQuestionsAnswered = interviewerUserMessages.length
      const interviewerClarificationsRequested = interviewerUserMessages.filter((msg) =>
        msg.message.includes("?")
      ).length
      const interviewerFeedbackAcknowledged = interviewerUserMessages.filter((msg) =>
        /thanks|got it|understand|cool|okay|ok/i.test(msg.message)
      ).length
      const proactiveInteractions =
        interviewerQuestionsAnswered > 0 || partnerMessagesSent > 0 ? 1 : 0

      const aiCollaborationMetrics = {
        partnerMessagesSent,
        partnerMessagesReceived,
        partnerHintsRequested: opts.revealedHints,
      }

      const interactionMetrics = {
        interviewerQuestionsAnswered,
        interviewerClarificationsRequested,
        interviewerFeedbackAcknowledged,
        proactiveInteractions,
        problemDifficulty: opts.selectedScenario?.difficulty,
        problemType: opts.selectedScenario?.type,
        skillsDemonstrated: opts.selectedScenario?.tags || [],
      }

      // Tests that failed inside our own harness never judged this candidate, so they are
      // dropped before anything is scored. Posting the raw summary meant a harness fault was
      // recorded as a failed attempt: with three of five rows failing on "assert.deepEqual is
      // not a function", a candidate who had fixed the real bug went to the mastery
      // calculation as 2/5, which is 52 mastery instead of 88. That number is the
      // spaced-repetition input, so our bug rescheduled their review as a failure.
      const finalSourceRevision = await executionSourceRevision(opts.code, opts.workspaceContext)
      const currentTests = opts.testResults.filter(
        (test) =>
          !finalSourceRevision ||
          !test.sourceRevision ||
          test.sourceRevision === finalSourceRevision
      )
      const judged = calculateFeedbackTestMetrics(currentTests)
      const testSummary = {
        passed: judged.testsPassed,
        total: judged.testsTotal,
        failed: judged.testsTotal - judged.testsPassed,
        passRate: judged.testsTotal ? (judged.testsPassed / judged.testsTotal) * 100 : 0,
      }

      const feedbackText = `Completed ${opts.selectedScenario?.title} with ${testSummary.passed}/${testSummary.total} tests passing`
      const solutionCode = isWorkspaceScenario(opts.selectedScenario)
        ? getWorkspacePrimaryCode(opts.selectedScenario, opts.workspaceContext)
        : opts.code
      let calculatedPerformanceScore = testSummary.passRate
      const efficiencyData = analyzeCodeEfficiency(
        solutionCode,
        opts.selectedScenario.type === "dsa" ? opts.selectedScenario.optimalComplexity : undefined
      )

      // Guests build the same feedback request as signed-in users but never
      // stream it: /api/feedback/stream is auth-gated, and the score is what
      // the post-trial sign-in is traded for. The staged request in
      // lastFeedbackRequestRef is what the sign-in handler streams the moment
      // the session has migrated to the new account.
      if (opts.currentSessionId && opts.code.trim()) {
        try {
          // Prepare conversation transcript - NOW includes ALL messages including post-interview discussion
          const conversationTranscript = buildConversationTimeline(
            finalInterviewerMessages,
            opts.chatMessages
          )

          // Build phase tracking info for scoring
          const phaseTracking = {
            submittedFromPhase: opts.getCurrentInterviewPhase(),
            testsRanBeforeSubmit: opts.testResults.length > 0,
            hadDiscussionPhase: opts.conversationTracker.approachExplained,
            conversationTracker: {
              approachExplained: opts.conversationTracker.approachExplained,
              approachType: opts.conversationTracker.approachType,
              edgeCasesMentioned: opts.conversationTracker.edgeCasesMentioned,
              hintsGiven: opts.conversationTracker.hintsGiven,
            },
          }

          // ================================================================
          // TWO-PHASE FEEDBACK: Get instant scores, then poll for rich feedback
          // Phase 1: Instant algorithmic scores (< 3 seconds)
          // Phase 2: Rich AI-generated narrative (background, polled)
          // ================================================================
          // ================================================================
          // STREAMING FEEDBACK: Edge function with NO TIMEOUT
          // Scores stream in immediately, then rich feedback follows
          // ================================================================
          const hintsUsedCount = opts.revealedHintIndices.size + opts.revealedAIHintIndices.size
          const feedbackRequest = {
            sessionContext: opts.sessionContext,
            sessionId: opts.currentSessionId,
            // Null for guests: the sign-in handler stamps the freshly created
            // uid onto the staged request after the session migrates.
            userId: opts.user?.id ?? null,
            code: solutionCode,
            language: opts.selectedLanguage,
            testsPassed: testSummary.passed,
            testsTotal: testSummary.total,
            testResults: currentTests,
            scenarioType: opts.selectedScenario?.type,
            scenarioTitle: opts.selectedScenario?.title,
            scenarioId: opts.selectedScenario?.id,
            scenarioDifficulty: opts.selectedScenario?.difficulty,
            scenarioPattern:
              opts.selectedScenario.type === "dsa" ? opts.selectedScenario.pattern : undefined,
            conversationTranscript,
            partnerMessages: opts.chatMessages.filter((m) => m.type === "ai").map((m) => m.message),
            phaseTracking,
            silentNotes: opts.conversationTracker.silentNotes || [],
            efficiencyMetrics: efficiencyData,
            submittedFromPhase: opts.getCurrentInterviewPhase(),
            testsRanBeforeSubmit: opts.testResults.length > 0,
            // For mastery score calculation in persist endpoint
            hintsUsed: hintsUsedCount,
            elapsedTimeSeconds: opts.elapsedTime,
            guidedLabEvidence: getGuidedAttemptProgress(
              opts.selectedScenario.id,
              opts.currentSessionId
            )?.evidence,
            bugfixEvidenceEvents: bugfixEvidencePayload,
            bugfixExpectedTouchedFiles,
            bugfixFinalSourceRevision: finalSourceRevision,
            // The root-cause rubric and ground truth are NOT posted from the client:
            // they are answer content and now live only in the sealed legacy registry.
            // The feedback stream route sources them server-side for scoring.
          }

          // Stage the request for both audiences: signed-in users stream it
          // now; guests stream it from the sign-in handler after migration.
          opts.lastFeedbackRequestRef.current = feedbackRequest

          if (opts.user) {
            // Start streaming feedback - scores come first, then rich feedback
            // The useEffect above handles updating state as events stream in
            opts.streamingFeedback.startStreaming({ ...feedbackRequest, userId: opts.user.id })

            // Set initial values while streaming
            calculatedPerformanceScore = testSummary.passRate // Will be updated by stream
          }
        } catch (feedbackError) {
          console.error("Error generating feedback:", feedbackError)
          toast.error("Feedback generation failed", {
            description: "Applying automated fallback scoring.",
          })
          if (opts.lastFeedbackRequestRef.current) {
            opts.applyFallbackFeedback(opts.lastFeedbackRequestRef.current)
          }
        }
      }

      // Don't set placeholder feedback - wait for streaming to complete
      // The useEffect watching streamingFeedback.state will update these
      // Only set initial performance score based on test results (will be updated by streaming)
      //
      // Signed-in only: a guest's score stays out of page state entirely, so
      // no surface (modal, feedback view, devtools-visible props) can show it
      // before the sign-in that pays for it. It reaches the UI again via the
      // post-signup stream.
      if (opts.user) {
        opts.setPerformanceScore(calculatedPerformanceScore)
      }

      // Save basic session completion data (code, test results, etc.)
      // NOTE: The persist endpoint will handle saving the AI-generated feedback and scores
      // We only save basic data here with feedbackStatus: "processing"
      if (opts.currentSessionId && opts.user) {
        try {
          // Save basic session data - feedback and scores will be updated by /api/feedback/persist
          await updateInterviewSession(opts.currentSessionId, undefined, undefined, {
            code: solutionCode,
            language: opts.selectedLanguage,
            testResults: opts.testResults,
            timeComplexity: efficiencyData?.estimatedTimeComplexity,
            spaceComplexity: efficiencyData?.estimatedSpaceComplexity,
            efficiencyScore: efficiencyData?.efficiencyScore,
            bugfixEvidenceEvents: bugfixEvidencePayload,
          })

          opts
            .trackSessionCompletion({
              sessionId: opts.currentSessionId,
              finalCode: solutionCode,
              language: opts.selectedLanguage,
              testsPassed: testSummary.passed,
              testsTotal: testSummary.total,
              efficiencyScore: efficiencyData?.efficiencyScore || 50,
            })
            .catch((err) => console.error("Session metrics tracking failed:", err))

          // Note: Spaced repetition update will be triggered by persist endpoint
          // after mastery score is properly calculated

          if (opts.isFromRoadmap && opts.selectedScenario && opts.activeRoadmap) {
            opts.markQuestionCompleted(opts.selectedScenario.id, calculatedPerformanceScore)
            const minutesSpent = Math.round(opts.elapsedTime / 60)
            if (minutesSpent > 0) {
              opts.addActualTime(minutesSpent)
            }
            sessionStorage.setItem(
              "roadmap-question-just-completed",
              JSON.stringify({
                scenarioId: opts.selectedScenario.id,
                roadmapId: opts.activeRoadmap.id,
                timestamp: Date.now(),
              })
            )
            toast.success("Progress saved to your roadmap!")
          }

          const isSystemDesign = opts.selectedScenario?.type === "system-design"
          const shouldStore = opts.selectedScenario?.id && (solutionCode.trim() || isSystemDesign)

          if (shouldStore) {
            sessionFetch("/api/rag", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                action: "store-solution",
                userId: opts.user.id,
                problemId: opts.selectedScenario.id,
                problemTitle: opts.selectedScenario.title,
                solutionCode:
                  solutionCode || (isSystemDesign ? "// Design discussion completed via chat" : ""),
                language: opts.selectedLanguage,
                passed: isSystemDesign ? true : testSummary.passed === testSummary.total,
                score: calculatedPerformanceScore,
                problemType: opts.selectedScenario.type,
              }),
            }).catch((err) => console.error("Solution storage error:", err))
          }

          sessionFetch("/api/vectorize-session", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              userId: opts.user.id,
              sessionId: opts.currentSessionId,
              scenarioId: opts.selectedScenario?.id,
              scenarioTitle: opts.selectedScenario?.title,
              language: opts.selectedLanguage,
              code: solutionCode,
              testResults: opts.testResults,
              timeSpent: opts.elapsedTime,
              aiCollaborationMetrics,
              interactionMetrics,
              efficiencyMetrics: efficiencyData,
              scores: {
                correctness:
                  opts.testResults.length > 0
                    ? (opts.testResults.filter((t: TestResult) => t.passed).length /
                        opts.testResults.length) *
                      100
                    : 0,
                efficiency: efficiencyData.efficiencyScore,
                codeQuality: 70,
                reasoningExplanation: aiCollaborationMetrics.partnerMessagesSent > 0 ? 50 : 0,
                aiCollaboration: aiCollaborationMetrics.partnerMessagesSent > 0 ? 50 : 0,
                overall: calculatedPerformanceScore,
              },
            }),
          }).catch((err) => console.error("Vectorization error:", err))
        } catch (error) {
          console.error("Error updating session on completion:", error)
          toast.warning("Session progress may not be fully saved", {
            description:
              "Your feedback is still available, but progress tracking may be incomplete.",
          })
        }
      } else if (opts.currentSessionId && opts.isGuestMode && opts.guestId) {
        // Since the score lock, this PUT is the score's ONLY copy (local
        // guest data deliberately stores none), so it cannot be
        // fire-and-forget: one retry, and a failure event the funnel can
        // see — a silent loss here means the migrated account's session
        // arrives empty.
        const putCompletion = async (): Promise<Response | null> => {
          try {
            return await sessionFetch("/api/guest-session", {
              method: "PUT",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                sessionId: opts.currentSessionId,
                guestId: opts.guestId,
                performanceScore: calculatedPerformanceScore,
                feedback: feedbackText,
                finalCode: opts.code,
                language: opts.selectedLanguage,
                testResults: opts.testResults,
                timeComplexity: efficiencyData?.estimatedTimeComplexity,
                spaceComplexity: efficiencyData?.estimatedSpaceComplexity,
                efficiencyScore: efficiencyData?.efficiencyScore,
              }),
            })
          } catch {
            return null
          }
        }
        const isAlreadySaved = (response: Response | null) =>
          // 409 means the server refused a DUPLICATE completion write — the
          // score is already stored, so this is success, not a loss.
          response !== null && response.status === 409
        let completionResponse = await putCompletion()
        if (
          !isAlreadySaved(completionResponse) &&
          (!completionResponse || !completionResponse.ok)
        ) {
          completionResponse = await putCompletion()
        }
        if (
          !isAlreadySaved(completionResponse) &&
          (!completionResponse || !completionResponse.ok)
        ) {
          console.error("Guest completion PUT failed", completionResponse?.status)
          trackEvent("guest_score_put_failed", { status: completionResponse?.status ?? 0 })
        }
      }

      // Show signup prompt for guest users
      if (opts.isGuestMode && opts.guestId) {
        // Guest funnel: the trial reached the score screen
        // No score on the event: analytics payloads are visible in the
        // network tab, and the score is withheld until sign-in.
        trackEvent("guest_trial_completed", {
          scenarioId: opts.selectedScenario?.id,
        })
        setTimeout(() => opts.setShowSignupPrompt(true), 2000)
        markFreeTrialUsed()
        if (opts.currentSessionId && opts.selectedScenario) {
          saveGuestSessionData({
            sessionId: opts.currentSessionId,
            scenarioId: opts.selectedScenario.id,
            scenarioTitle: opts.selectedScenario.title,
            startedAt: new Date().toISOString(),
            feedback: {
              // Score deliberately absent (see GuestSessionData): the server
              // copy keeps it and migration carries it to the new account.
              summary: feedbackText,
              feedbackData: null,
            },
          })
        }
      }
    } catch (error) {
      console.error("Error generating final feedback:", error)
      toast.error("Failed to generate feedback")
    } finally {
      isGeneratingFeedbackRef.current = false
      opts.setIsGeneratingFeedback(false)
    }
  }

  return { proceedToFinalFeedback }
}
