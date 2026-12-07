import { responseIdentitySchema } from "@/lib/ai-response-feedback/contract"
import { evidenceMatchesLab } from "@/lib/bugfix/guided-lab/assessment/validation"
import { summarizeLabFeedback } from "@/lib/bugfix/guided-lab/assessment/summary"
import { getGuidedLabScenario } from "@/lib/bugfix/guided-lab/scenarios"
import { labEvidenceSchema } from "@/lib/bugfix/guided-lab/assessment/schema"
import { buildLabAssessment } from "@/lib/bugfix/guided-lab/assessment/report"
import { reviewLabAssessment } from "@/lib/bugfix/guided-lab/assessment/review.server"
import { sessionContextSchema } from "@/lib/interview/session-context/schema"
import {
  buildSessionBaselinePrompt,
  buildSessionEvidencePrompt,
} from "@/lib/interview/session-context/prompts"
/**
 * Streaming Feedback API - Edge Function
 *
 * This route serves EVERY scenario type except system design: DSA, bugfix,
 * optimization, security, and add-functionality all reach it via
 * useInterviewFeedback -> useStreamingFeedback. System design alone goes to
 * the Node route (/api/generate-feedback). Anything that changes user-visible
 * DSA or bugfix scores has to change HERE, not only in lib/feedback/scoring/*.
 *
 * HISTORICAL NOTE: this was originally an Edge function to escape Vercel's
 * 10s Hobby serverless timeout by streaming. That constraint is gone:
 * vercel.json already grants maxDuration 30 to every app/api function, the
 * platform default is now far higher, and Vercel no longer recommends Edge
 * (Fluid Compute runs Node in the same regions at the same price). The
 * remaining reason this is separate is inertia plus the Firebase-Admin split
 * (Edge cannot use it, hence /api/feedback/persist). See
 * docs/plans/technical-chores.md for the migration assessment.
 *
 * Flow:
 * 1. Receive session data
 * 2. Calculate instant scores (no AI, < 100ms)
 * 3. Stream scores immediately
 * 4. Run AI operations
 * 5. Stream rich feedback as it generates
 */

import { NextRequest } from "next/server"
import { waitUntil } from "@vercel/functions"
import { verifyAuthEdge } from "@/lib/auth-edge"
import {
  generateFeedbackResponseEdge,
  validateConversationEdge,
  extractConversationEvidenceEdge,
  type EdgeUsageSink,
} from "@/lib/ai-providers-edge"
// Direct imports to avoid pulling in Node.js dependencies via barrel exports
import { sanitizeTestCount, sanitizeEfficiencyScore } from "@/lib/feedback/request-schema"
import { preScreenConversation } from "@/lib/feedback/pre-screening"
import {
  calculateFeedbackTestMetrics,
  feedbackTestResultsSchema,
} from "@/lib/feedback/test-result-metrics"
import { applyRootCauseAssessment } from "@/lib/bugfix/reasoning-assessment"
import { analyzeCodeCompleteness } from "@/lib/feedback/completeness-analysis"
import { parseFeedbackSections, buildSilentNotesContext } from "@/lib/feedback/parsers"
import { completeFeedbackSections } from "@/lib/feedback/structured-feedback-schema"
import { calculateInstantScores, buildSignalsFromMetrics } from "@/lib/feedback/score-accumulator"
import {
  analyzeAICodeOverlap,
  getDefaultValidation,
  calculateValidatedScores,
  applyScoreFloors,
  buildEvidenceSummary,
} from "@/lib/feedback/edge-utils"
import { analyzeTranscriptForMistakesEdge } from "@/lib/feedback/transcript-analysis-edge"
import { reportEdgeUsageInBackground, type EdgeUsageReport } from "@/lib/usage/edge-reporter"
// lib/logger has zero imports and touches no Node builtins, so it is safe in the
// Edge runtime. This route previously used console.* only, which meant every
// failure on the path that scores DSA, bugfix, optimization, security, and
// add-functionality sessions landed in a short-retention Edge log and nowhere else.
import { logger } from "@/lib/logger"
import { enforceFeedbackStreamRateLimit } from "@/lib/rate-limiting/enforce"
import { summarizeBugfixEvidence } from "@/lib/bugfix/evidence"
import {
  buildSubmissionEffortNotice,
  type SubmissionEffort,
} from "@/lib/feedback/submission-effort"
import { buildBugfixPostSessionReport } from "@/lib/bugfix/report"
import {
  calculateBugfixEvidenceScore,
  isNoFixSubmission,
  NO_FIX_OVERALL_CAP,
  mapBugfixBreakdownToCategoryScores,
} from "@/lib/bugfix/scoring"
import {
  scoreBugfixSemantics,
  fitTranscript,
  BUGFIX_SEMANTIC_NEUTRAL,
  BUGFIX_SEMANTIC_SILENT,
} from "@/lib/bugfix/semantic-scorer"
import { loadSealedPack } from "@/lib/scenarios/sealed/registry.server"
import { loadSealedLegacyBugfix } from "@/lib/scenarios/sealed/legacy-registry.server"
import type {
  BugfixEvidenceEvent,
  BugfixEvidenceSummary,
  BugfixScoreBreakdown,
} from "@/lib/bugfix/types"

// CRITICAL: Edge runtime for no timeout on streaming
export const runtime = "edge"

const SSE_HEARTBEAT_INTERVAL_MS = 10_000

// ============================================================================
// Rate limiting (Edge)
// ============================================================================
//
// This route was gated by verifyAuthEdge alone: no rate limit, no quota check,
// no budget check. One authenticated account could call it in a loop, and each
// call makes up to FIVE AI requests (conversation validation, evidence
// extraction, silent-notes analysis, bugfix semantic scoring, feedback
// generation) at high reasoning effort.
//
// ============================================================================
// Global daily spend ceiling (Edge)
// ============================================================================
//
// isGlobalCeilingExceeded is consulted in exactly ONE place on the platform:
// inside checkQuota. Every route that does not call checkQuota therefore
// bypasses the $250/day kill-switch, and this route is the largest of them. It
// cannot call it directly either — the counter lives in Firestore and Edge
// cannot load Firebase Admin — so it asks the Node side, exactly as it already
// does for usage reporting.

interface CeilingProbe {
  exceeded: boolean
  checkedAtMs: number
}

/**
 * Per-isolate cache of the last probe. 60 seconds bounds the extra internal
 * request to at most one per isolate per minute, against a route that is about
 * to make up to five reasoning-model calls, while keeping the reaction time to
 * a tripped ceiling well under the window in which real money accumulates.
 */
const CEILING_PROBE_TTL_MS = 60_000

/**
 * How long a verdict may keep standing in for a refresh that will not complete.
 *
 * The cache is only ever WRITTEN on a successful probe, so a verdict of
 * "exceeded" followed by a probe that can no longer reach our own origin (a lost
 * CRON_SECRET, a bad NEXT_PUBLIC_SITE_URL, an origin outage) is replayed on
 * every subsequent request with nothing able to clear it. That is a latch: the
 * route refuses feedback to every user finishing an interview until the isolate
 * happens to be recycled, and no amount of the ceiling actually being fine can
 * release it.
 *
 * Five minutes keeps a genuinely tripped ceiling in force well past any
 * transient blip (and the probe is retried on every request in the meantime, so
 * recovery is immediate once the origin answers), then expires rather than
 * latching. What is left after expiry is the documented default below: a probe
 * we cannot complete says nothing about spend, and per-user rate limits and
 * budgets still apply.
 */
const CEILING_PROBE_MAX_STALE_MS = 5 * 60_000

/**
 * The probe is an extra hop in front of feedback the user is already waiting on
 * after a 20-45 minute interview. Unbounded, a hung internal call holds the
 * request open indefinitely with no error and no feedback. Three seconds is far
 * above a same-region internal round trip and bounds the worst case to a pause
 * rather than a hang.
 */
const CEILING_PROBE_TIMEOUT_MS = 3_000

let cachedCeilingProbe: CeilingProbe | null = null

/**
 * The verdict to fall back on when the probe cannot be completed: the last known
 * one, for as long as it still means something. Beyond CEILING_PROBE_MAX_STALE_MS
 * it is discarded so a refusal cannot outlive the evidence for it.
 */
function lastKnownCeilingVerdict(nowMs: number): boolean {
  if (!cachedCeilingProbe) return false

  const ageMs = nowMs - cachedCeilingProbe.checkedAtMs
  if (ageMs > CEILING_PROBE_MAX_STALE_MS) {
    logger.warn("[Streaming Feedback] Discarding an expired global spend ceiling verdict", {
      exceeded: cachedCeilingProbe.exceeded,
      ageMs,
    })
    cachedCeilingProbe = null
    return false
  }

  return cachedCeilingProbe.exceeded
}

/**
 * Ask the Node side whether the platform-wide daily ceiling has been reached.
 *
 * Returns false (allow) when the probe itself cannot be completed, which is a
 * DIFFERENT decision from the one lib/global-spend-guard.ts makes, and
 * deliberately so. That function fails closed because an unreadable ledger means
 * spend is genuinely invisible. Here the equivalent failure is already covered:
 * a Firestore error makes isGlobalCeilingExceeded return true, the probe
 * returns ceilingExceeded: true, and this route blocks. The only case that
 * reaches the fallback is "Edge could not reach our own origin", which says
 * nothing about spend, and the cost of guessing wrong is denying a user the
 * feedback for an interview they have just spent 45 minutes on. A recent cached
 * verdict is preferred over a guess, and per-user rate limits and budgets still
 * apply either way.
 */
async function isGlobalSpendCeilingReached(): Promise<boolean> {
  const nowMs = Date.now()
  if (cachedCeilingProbe && nowMs - cachedCeilingProbe.checkedAtMs < CEILING_PROBE_TTL_MS) {
    return cachedCeilingProbe.exceeded
  }

  const secret = process.env.CRON_SECRET
  const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "")
  const origin =
    configuredOrigin || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null)

  if (!secret || !origin) {
    logger.error("[Streaming Feedback] Cannot check the global spend ceiling: misconfigured", {
      reason: !secret ? "CRON_SECRET unset" : "no NEXT_PUBLIC_SITE_URL or VERCEL_URL",
    })
    return lastKnownCeilingVerdict(nowMs)
  }

  try {
    const response = await fetch(`${origin}/api/internal/usage`, {
      method: "GET",
      headers: { Authorization: `Bearer ${secret}` },
      signal: AbortSignal.timeout(CEILING_PROBE_TIMEOUT_MS),
    })
    if (!response.ok) {
      throw new Error(`Ceiling probe responded ${response.status}`)
    }
    const data = (await response.json()) as {
      ceilingExceeded?: unknown
      spendToday?: unknown
      ceiling?: unknown
    }
    const exceeded = data.ceilingExceeded === true
    cachedCeilingProbe = { exceeded, checkedAtMs: nowMs }
    if (exceeded) {
      logger.error("[Streaming Feedback] Global daily spend ceiling reached, refusing feedback", {
        spendToday: data.spendToday,
        ceiling: data.ceiling,
      })
    }
    return exceeded
  } catch (error) {
    logger.error("[Streaming Feedback] Global spend ceiling probe failed", { error })
    // Prefer a recent verdict to a guess, but only while it is recent; see the
    // notes above on why this neither fails closed the way the Firestore-side
    // guard does nor lets a refusal latch.
    return lastKnownCeilingVerdict(nowMs)
  }
}

// ============================================================================
// Input bounds
// ============================================================================
//
// conversationTranscript was mapped verbatim into the payload of up to five AI
// calls. Nothing bounded the number of messages or their length, so the cost of
// a single request was a function of what the caller chose to send.

/**
 * 400 messages. A 45-minute interview at a message every ten seconds is ~270,
 * so this does not touch a real session; it stops a synthetic one. When it does
 * bite, the HEAD and TAIL are kept rather than a prefix: the approach is stated
 * at the start and the complexity discussion at the end, and both are scored.
 */
const MAX_TRANSCRIPT_MESSAGES = 400

/**
 * 4,000 characters per message (~1,000 tokens). Roughly 20x a long human chat
 * turn, and code lives in its own field rather than in the transcript. The
 * downstream helpers already truncate for their own prompts, but they do so
 * AFTER building the full joined string, so an unbounded message was still
 * materialised (and, for the bugfix path, still priced) before anything trimmed.
 */
const MAX_MESSAGE_CHARS = 4_000

/** ~30k characters. Trade-off reviews need the implementation, not a short prefix. */
const MAX_CODE_CHARS = 30_000

/** AI partner turns feed the copy-detection overlap scan, which is O(code x messages). */
const MAX_PARTNER_MESSAGES = 200

const optionalGenerationId = responseIdentitySchema.shape.generationId.optional().catch(undefined)

interface RawTranscriptMessage {
  generationId?: string
  type?: string
  role?: string
  message?: string
  content?: string
  lane?: string
  reaction?: "acknowledged"
  timestamp?: number
  id?: string
}

/** Clamp one message's text, preserving its shape for every downstream reader. */
function boundMessageText(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined
  return value.length > MAX_MESSAGE_CHARS ? value.slice(0, MAX_MESSAGE_CHARS) : value
}

/**
 * Bound an untrusted transcript ONCE, at the edge of the handler, so every
 * later reader (message counts, pre-screening, the AI payloads) sees the same
 * bounded value and no unbounded copy survives anywhere.
 */
function boundTranscript(raw: unknown): { messages: RawTranscriptMessage[]; truncated: boolean } {
  if (!Array.isArray(raw)) return { messages: [], truncated: false }

  const kept =
    raw.length <= MAX_TRANSCRIPT_MESSAGES
      ? raw
      : [
          ...raw.slice(0, Math.floor(MAX_TRANSCRIPT_MESSAGES / 2)),
          ...raw.slice(-Math.ceil(MAX_TRANSCRIPT_MESSAGES / 2)),
        ]

  return {
    messages: kept.map((entry: RawTranscriptMessage) => ({
      generationId: optionalGenerationId.parse(entry?.generationId),
      lane: entry?.lane,
      ...(entry?.reaction === "acknowledged" ? { reaction: entry.reaction } : {}),
      timestamp: typeof entry?.timestamp === "number" ? entry.timestamp : undefined,
      id: entry?.id,
      type: entry?.type,
      role: entry?.role,
      message: boundMessageText(entry?.message),
      content: boundMessageText(entry?.content),
    })),
    truncated: raw.length > MAX_TRANSCRIPT_MESSAGES,
  }
}

export async function POST(request: NextRequest) {
  // Verify the caller before streaming any paid AI output. Header-only check so
  // the request body stays available for processRequest().
  const auth = await verifyAuthEdge(request)
  if (!auth.authenticated || !auth.userId) {
    // Every refusal this route can return carries a `code` and a `message`
    // written for the person reading it, matching the contract
    // lib/quota-enforcement.ts already uses. The client cannot tell a rate
    // limit from a capacity pause from a crash off an HTTP status alone, and a
    // user who has just finished a 45-minute interview is owed the difference.
    return new Response(
      JSON.stringify({
        error: "Unauthorized",
        message: "Please sign in again to see your feedback. Your session is saved.",
        code: "AUTH_REQUIRED",
      }),
      {
        status: 401,
        headers: { "Content-Type": "application/json" },
      }
    )
  }
  const authenticatedUserId = auth.userId

  // Rate limit BEFORE the stream is opened. Once the SSE response is returned
  // the client renders a progress UI, so a refusal has to be an ordinary HTTP
  // error the caller can surface, not an `error` event mid-stream.
  const rateLimitResponse = await enforceFeedbackStreamRateLimit(authenticatedUserId)
  if (rateLimitResponse) {
    const unavailable = rateLimitResponse.status === 503
    const message = unavailable
      ? "Feedback protection is temporarily unavailable. Your session is saved; please retry shortly."
      : "You requested feedback too quickly. Your session is saved; please wait a moment and retry."
    const headers = new Headers(rateLimitResponse.headers)
    headers.set("Content-Type", "application/json")
    const retryAfter = Number(headers.get("Retry-After") ?? "60")
    return new Response(
      JSON.stringify({
        error: message,
        message,
        code: unavailable ? "RATE_LIMIT_UNAVAILABLE" : "RATE_LIMITED",
        retryAfter,
      }),
      { status: rateLimitResponse.status, headers }
    )
  }

  // Aggregate kill-switch, after the cheap rate-limit check and before the
  // (expensive, remote) AI calls. 503 rather than 429: this is not the caller's
  // fault and retrying with a different account will not help.
  if (await isGlobalSpendCeilingReached()) {
    const capacityMessage =
      "AI feedback is paused for everyone right now because the platform hit its daily usage limit. " +
      "Nothing is wrong with your session and it is saved. Please try again in an hour."
    return new Response(
      JSON.stringify({
        error: capacityMessage,
        message: capacityMessage,
        code: "GLOBAL_CAPACITY_LIMIT",
      }),
      {
        status: 503,
        headers: { "Content-Type": "application/json", "Retry-After": "3600" },
      }
    )
  }

  const encoder = new TextEncoder()

  // Create a TransformStream for streaming
  const stream = new TransformStream()
  const writer = stream.writable.getWriter()

  // Helper to send SSE events. Disconnect-tolerant: a closed tab makes writes
  // reject, and before 2026-08-18 that rejection aborted the whole pipeline at
  // the next `await sendEvent`, orphaning the session in feedback_status
  // "processing" forever (found via a real user's stuck session). Now the
  // first failed write flips clientGone and later frames become no-ops, so
  // generation and the server-side persist below always run to completion.
  let clientGone = false
  let writeQueue: Promise<void> = Promise.resolve()
  const writeFrame = (payload: string): Promise<void> => {
    if (clientGone) return Promise.resolve()

    const write = writeQueue
      .then(async () => {
        if (clientGone) return
        await writer.write(encoder.encode(payload))
      })
      .catch(() => {
        clientGone = true
      })

    writeQueue = write
    return write
  }

  const sendEvent = async (event: string, data: unknown) => {
    await writeFrame(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  let heartbeatTimer: ReturnType<typeof setInterval> | null = null
  let heartbeatPending = false
  const startHeartbeat = () => {
    heartbeatTimer = setInterval(() => {
      if (clientGone || heartbeatPending) return
      heartbeatPending = true
      void writeFrame(": heartbeat\n\n").finally(() => {
        heartbeatPending = false
      })
    }, SSE_HEARTBEAT_INTERVAL_MS)
  }
  const stopHeartbeat = () => {
    if (heartbeatTimer) clearInterval(heartbeatTimer)
    heartbeatTimer = null
  }

  // Server-side persistence: the browser used to be the ONLY caller of
  // /api/feedback/persist, so its death mid-stream lost the feedback. The
  // stream route now persists the finished result itself, forwarding the
  // caller's own bearer token (this runtime has no Firebase Admin). The client
  // still persists too; the persist route's idempotency guard makes the race
  // safe, whoever lands first.
  const forwardedAuth = request.headers.get("authorization") ?? ""
  // Same origin resolution as the spend-ceiling probe above; request.url last
  // because test harnesses (and some proxies) hand this route a bare path.
  const resolvePersistUrl = (): string | null => {
    const configuredOrigin = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/+$/, "")
    const origin =
      configuredOrigin || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : null)
    if (origin) return `${origin}/api/feedback/persist`
    try {
      return new URL("/api/feedback/persist", request.url).toString()
    } catch {
      return null
    }
  }
  const persistServerSide = async (payload: Record<string, unknown>): Promise<boolean> => {
    const persistUrl = resolvePersistUrl()
    if (!persistUrl) {
      logger.error("[Streaming Feedback] Cannot resolve persist URL; server-side persist skipped", {
        sessionId: payload.sessionId,
      })
      return false
    }
    try {
      const isInternalAction =
        payload.outcome === "score_ready" || payload.outcome === "generation_failed"
      const response = await fetch(persistUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: forwardedAuth,
          ...(isInternalAction && process.env.CRON_SECRET
            ? { "x-feedback-internal-secret": process.env.CRON_SECRET }
            : {}),
        },
        body: JSON.stringify(payload),
      })
      if (!response.ok) {
        logger.error("[Streaming Feedback] Server-side persist rejected", {
          status: response.status,
          sessionId: payload.sessionId,
        })
      }
      if (payload.outcome === "score_ready" && response.ok) {
        const result = (await response.json().catch(() => null)) as { scoreSaved?: unknown } | null
        return result?.scoreSaved === true
      }
      return response.ok
    } catch (error) {
      logger.error("[Streaming Feedback] Server-side persist failed", {
        sessionId: payload.sessionId,
        error,
      })
      return false
    }
  }

  // Process in background while streaming.
  // Hoisted out of the try so the terminal catch can still name the session even
  // when request.json() is what threw, which is when the body is least knowable.
  let loggedScenarioId: unknown
  let loggedScenarioType: unknown
  // Set once the body names a real Firestore session owned by the caller; the
  // catch uses it to mark that session "failed" instead of leaving "processing".
  let persistTarget: { sessionId: string; userId: string } | null = null
  let scoreSnapshotSaved = false

  const processRequest = async () => {
    startHeartbeat()
    try {
      const body = await request.json()
      const {
        sessionId,
        userId,
        code: rawCode,
        language,
        testsPassed: rawTestsPassed,
        testsTotal: rawTestsTotal,
        scenarioType,
        scenarioTitle,
        scenarioId,
        scenarioDifficulty,
        scenarioPattern,
        conversationTranscript: rawConversationTranscript,
        partnerMessages: rawPartnerMessages,
        phaseTracking,
        silentNotes: existingSilentNotes,
        efficiencyMetrics,
        submittedFromPhase,
        testsRanBeforeSubmit,
        bugfixEvidenceEvents,
        bugfixExpectedTouchedFiles,
        bugfixRootCause,
        bugfixPrevention,
        bugfixRootCauseRubric,
        bugfixGroundTruth,
        elapsedTimeSeconds,
        hintsUsed,
      } = body

      const guidedScenario =
        typeof scenarioId === "string" ? getGuidedLabScenario(scenarioId) : undefined
      const guidedConfig = guidedScenario?.type === "bugfix" ? guidedScenario.guidedLab : undefined
      const parsedLabEvidence = labEvidenceSchema.safeParse(body.guidedLabEvidence)
      if (
        parsedLabEvidence.success &&
        guidedConfig &&
        !evidenceMatchesLab(
          parsedLabEvidence.data,
          guidedConfig,
          sessionId,
          guidedScenario?.type === "bugfix"
            ? (guidedScenario.workspace?.editableFilePaths ?? [])
            : []
        )
      ) {
        await sendEvent("error", {
          message: "Phase evidence belongs to another attempt. Your session is preserved.",
        })
        return
      }
      if (body.guidedLabEvidence !== undefined && !parsedLabEvidence.success) {
        await sendEvent("error", {
          message: "Phase evidence could not be validated. Your session is preserved.",
        })
        return
      }
      let guidedLabAssessment = guidedConfig
        ? buildLabAssessment(
            guidedConfig,
            parsedLabEvidence.success ? parsedLabEvidence.data : undefined
          )
        : null

      const parsedSessionContext = sessionContextSchema.safeParse(body.sessionContext)
      if (
        body.sessionContext !== undefined &&
        (!parsedSessionContext.success ||
          new TextEncoder().encode(JSON.stringify(body.sessionContext)).byteLength > 1_000_000)
      ) {
        await sendEvent("error", {
          message: "Session context could not be validated. Your session is preserved.",
        })
        return
      }
      const sessionContext = parsedSessionContext.success ? parsedSessionContext.data : undefined
      const workspaceEvidence = sessionContext
        ? buildSessionBaselinePrompt(sessionContext) + buildSessionEvidencePrompt(sessionContext)
        : ""
      const fullAttributedTranscript = sessionContext?.timeline
        .map(
          (entry) =>
            `${entry.role.toUpperCase()} to=${entry.lane} at=${entry.timestamp ?? "unknown (legacy)"} id=${entry.id}: ${entry.content}`
        )
        .join("\n\n")

      loggedScenarioId = scenarioId
      loggedScenarioType = scenarioType

      // The session owner in the body must be present AND match the verified
      // token. The client always sends it; requiring it closes the gap where an
      // omitted userId would skip the ownership check entirely.
      if (!userId || userId !== authenticatedUserId) {
        await sendEvent("error", { message: "Forbidden" })
        return
      }

      // Guest rounds have no Firestore session doc; only real sessions get the
      // server-side persist / failure marking.
      if (typeof sessionId === "string" && sessionId.length > 0) {
        persistTarget = { sessionId, userId }
      }

      // Untrusted numeric inputs: a non-numeric count would make passRate NaN
      // (which survives clamping into the scores event), and testsPassed >
      // testsTotal would make it >100% and trip every perfect-pass floor.
      const parsedTests =
        body.testResults === undefined
          ? undefined
          : feedbackTestResultsSchema.safeParse(body.testResults)
      if (parsedTests && !parsedTests.success) {
        await sendEvent("error", { message: "Invalid test results" })
        return
      }
      const judged = parsedTests?.success
        ? calculateFeedbackTestMetrics(parsedTests.data)
        : undefined
      const testsTotal = judged?.testsTotal ?? sanitizeTestCount(rawTestsTotal)
      const testsPassed =
        judged?.testsPassed ?? Math.min(sanitizeTestCount(rawTestsPassed), testsTotal)

      // Bound the free-text inputs ONCE, here, before anything reads them. Every
      // reader below (message counts, pre-screening, the five AI payloads) uses
      // these bounded values, so no unbounded copy of a caller-controlled string
      // survives into a priced call.
      const { messages: conversationTranscript, truncated: transcriptTruncated } =
        boundTranscript(rawConversationTranscript)
      const code = typeof rawCode === "string" ? rawCode.slice(0, MAX_CODE_CHARS) : ""
      const partnerMessages = Array.isArray(rawPartnerMessages)
        ? rawPartnerMessages.slice(0, MAX_PARTNER_MESSAGES)
        : rawPartnerMessages

      if (transcriptTruncated) {
        // Only reachable from a synthetic session, so it is worth seeing.
        logger.warn("[Streaming Feedback] Transcript exceeded the message cap", {
          userId: authenticatedUserId,
          received: Array.isArray(rawConversationTranscript) ? rawConversationTranscript.length : 0,
          cap: MAX_TRANSCRIPT_MESSAGES,
          scenarioId,
        })
      }

      // ========================================
      // PHASE 1: Instant Scores (< 100ms, no AI)
      // ========================================
      await sendEvent("phase", { phase: "calculating_scores", message: "Calculating scores..." })

      const codeAnalysis = code
        ? analyzeCodeCompleteness(code, language || "javascript")
        : { isIncomplete: true, hasActualLogic: false }

      // Derive actual message counts from transcript (not hardcoded 0)
      const transcriptArray =
        conversationTranscript && Array.isArray(conversationTranscript)
          ? conversationTranscript
          : []
      const candidateMessageCount = transcriptArray.filter(
        (m: { role?: string; type?: string }) =>
          m.role === "candidate" || m.role === "user" || m.type === "user"
      ).length
      const interviewerMessageCount = transcriptArray.filter(
        (m: { role?: string; type?: string }) =>
          m.role === "interviewer" || m.type === "interviewer"
      ).length

      // Summarized before the instant score, so a no-fix bugfix submission is capped from the
      // first number the candidate sees, not only after refinement.
      let bugfixEvidenceSummary: BugfixEvidenceSummary | null =
        !guidedConfig && scenarioType === "bugfix" && Array.isArray(bugfixEvidenceEvents)
          ? summarizeBugfixEvidence({
              events: bugfixEvidenceEvents as BugfixEvidenceEvent[],
              netModifiedFiles:
                sessionContext &&
                sessionContext.files.every((file) => file.status !== "baseline_unknown")
                  ? sessionContext.files
                      .filter((file) => file.status === "modified")
                      .map((file) => file.path)
                  : undefined,
              expectedTouchedFiles: Array.isArray(bugfixExpectedTouchedFiles)
                ? bugfixExpectedTouchedFiles
                : [],
              finalSourceRevision:
                typeof body.bugfixFinalSourceRevision === "string"
                  ? body.bugfixFinalSourceRevision
                  : undefined,
            })
          : null
      const bugfixNoFix = isNoFixSubmission(bugfixEvidenceSummary)

      const signals = buildSignalsFromMetrics({
        testsPassed,
        testsTotal,
        efficiencyScore: sanitizeEfficiencyScore(efficiencyMetrics?.efficiencyScore),
        codeLength: code?.length || 0,
        hasActualLogic: codeAnalysis.hasActualLogic,
        approachExplained: phaseTracking?.conversationTracker?.approachExplained || false,
        complexityDiscussed: phaseTracking?.conversationTracker?.timeComplexityMentioned || false,
        edgeCasesIdentified: phaseTracking?.conversationTracker?.edgeCasesMentioned || [],
        hintsViewed: [],
        totalInterviewerMessages: interviewerMessageCount,
        totalChatMessages: candidateMessageCount,
        aiSuggestionsCopiedBlindly: 0,
        testsRanBeforeSubmit: testsRanBeforeSubmit ?? false,
        submittedFromPhase: submittedFromPhase || "unknown",
        scenarioType: scenarioType || "dsa",
        difficulty: scenarioDifficulty || "medium",
      })

      const instantScores = calculateInstantScores(signals)
      if (bugfixNoFix) {
        instantScores.overall = Math.min(instantScores.overall, NO_FIX_OVERALL_CAP)
      }
      if (guidedConfig)
        Object.assign(instantScores, {
          understanding: 0,
          problemSolving: 0,
          codeQuality: 0,
          communication: 0,
          overall: testsTotal ? Math.round((testsPassed / testsTotal) * 100) : 0,
        })

      // Send instant scores immediately
      await sendEvent("scores", {
        understanding: instantScores.understanding,
        problemSolving: instantScores.problemSolving,
        codeQuality: instantScores.codeQuality,
        communication: instantScores.communication,
        overall: instantScores.overall,
        flags: {
          silentSolution: instantScores.silentSolution,
          incompleteSolution: instantScores.incompleteSolution,
          aiCopyingDetected: instantScores.aiCopyingDetected,
        },
      })

      // ========================================
      // PHASE 2: AI Validation (parallel)
      // ========================================
      await sendEvent("phase", { phase: "analyzing", message: "Analyzing your interview..." })

      const passRate = testsTotal > 0 ? (testsPassed / testsTotal) * 100 : 0
      // Both legacy type/message and current role/content clients must provide
      // the same candidate evidence to pre-screening and the semantic scorer.
      const normalizedTranscript = conversationTranscript.map((message) => ({
        role:
          message.type === "user" || message.role === "user" || message.role === "candidate"
            ? "user"
            : "interviewer",
        content: message.message || message.content || "",
      }))
      const preScreen = preScreenConversation(normalizedTranscript)
      const aiCodeOverlap = analyzeAICodeOverlap(code, partnerMessages)
      const hasBlindCopying =
        scenarioType !== "bugfix" &&
        aiCodeOverlap.hasHighOverlap &&
        !aiCodeOverlap.modificationsMade
      const bugfixScoreBreakdownPreSemantic: BugfixScoreBreakdown | null = bugfixEvidenceSummary
        ? calculateBugfixEvidenceScore(bugfixEvidenceSummary, {
            difficulty: scenarioDifficulty || "medium",
          })
        : null

      // Prepare transcript
      const transcriptMessages =
        conversationTranscript && Array.isArray(conversationTranscript)
          ? conversationTranscript.map(
              (msg: { type?: string; role?: string; message?: string; content?: string }) => ({
                role:
                  msg.type === "user" || msg.role === "user" || msg.role === "candidate"
                    ? ("user" as const)
                    : msg.role === "ai_partner"
                      ? ("ai_partner" as const)
                      : ("interviewer" as const),
                content: msg.message || msg.content || "",
              })
            )
          : []

      // The semantic scorer judges hypothesis / root cause / prevention from what the
      // candidate SAID. With no candidate turn (they ran and edited code but never spoke to
      // the interviewer) there is nothing to judge, and scoring an empty transcript would
      // return low marks and dock the 28% the redesign moved onto the transcript. Only run
      // it when the candidate actually spoke; otherwise stay at the neutral floor.
      const hasCandidateTurn = transcriptMessages.some(
        (m) => m.role === "user" && m.content.trim().length > 0
      )

      // Sealed grading content (SERVER-LOADED, never client-trusted). Two sources:
      //   - stdout-oracle packs: rubric + ground truth from the sealed pack module.
      //   - legacy assert-based bugfix (the locked bank of 10): root cause, ground
      //     truth, and rubric now live in the sealed legacy registry instead of the
      //     client bundle, so we source them here exactly as the client used to post
      //     them (scoring behavior is preserved byte-for-byte).
      // Both return null for any other scenario, so non-bugfix feedback is unchanged.
      // This is the only path where sealed solution content reaches an LLM.
      let sealedRubric: string[] | null = null
      let sealedGroundTruth: string | null = null
      // The legacy rubric ALSO feeds the feedback-generation prompt below (the client
      // no longer posts it). Packs keep their prior behavior: the prompt still uses the
      // client-sent generic pack rubric, not the sealed debrief rubric.
      let sealedLegacyRubric: string[] | null = null
      let sealedFixTradeoffs: string | undefined
      // Only rounds built on an AI agent's code carry this; it switches on agent-review scoring.
      let sealedAgentReviewRubric: string[] | undefined
      if (scenarioType === "bugfix" && typeof scenarioId === "string" && scenarioId) {
        try {
          const sealed = await loadSealedPack(scenarioId)
          if (sealed) {
            sealedRubric = sealed.debriefRubric.length > 0 ? sealed.debriefRubric : null
            sealedGroundTruth = [
              sealed.bugSummary,
              `Bug location: ${sealed.bugLocation}.`,
              sealed.minimalFix,
            ]
              .filter(Boolean)
              .join(" ")
          } else {
            const legacy = await loadSealedLegacyBugfix(scenarioId)
            if (legacy) {
              sealedFixTradeoffs = legacy.fixTradeoffs
              sealedAgentReviewRubric =
                legacy.agentReviewRubric && legacy.agentReviewRubric.length > 0
                  ? legacy.agentReviewRubric
                  : undefined
              sealedLegacyRubric =
                legacy.rootCauseRubric && legacy.rootCauseRubric.length > 0
                  ? legacy.rootCauseRubric
                  : null
              sealedRubric = sealedLegacyRubric
              sealedGroundTruth =
                typeof legacy.bugDescription === "string" && legacy.bugDescription
                  ? legacy.bugDescription
                  : null
            }
          }
        } catch (error) {
          // Sealed content unavailable, so grading falls back to the values the
          // CLIENT supplied. That is a scoring-integrity regression, not a cosmetic
          // degradation: the candidate is graded against a rubric they posted. It
          // was previously swallowed silently, so it could run indefinitely.
          logger.error("[Streaming Feedback] Sealed grading content unavailable", {
            scenarioId,
            scenarioType,
            error,
          })
        }
      }

      // Every auxiliary LLM call on this path bills real money and, until now,
      // reported none of it. Only the main feedback generation below called
      // reportEdgeUsageInBackground, so validation, evidence extraction, silent
      // notes and bugfix semantic scoring were all invisible to the cost ledger,
      // the per-user budget cap and the daily kill-switch at once. Four of the
      // five LLM calls behind this route spent money nothing could see.
      //
      // The sink is built per call so each one is attributed to the provider
      // that actually answered it, which after a fallback is not the provider
      // the chain started on — and to the SERVICE that made it, so the five
      // LLM calls behind one feedback request stay distinguishable in the
      // ledger instead of collapsing into one undifferentiated bucket.
      const trackEdgeSpend =
        (service: EdgeUsageReport["service"]): EdgeUsageSink =>
        (record): void => {
          reportEdgeUsageInBackground({
            userId: authenticatedUserId,
            // These are part of generating this session's feedback, so they
            // belong to the same event type as the main call. The service id
            // carries the finer distinction.
            eventType: "feedback_generation",
            service,
            provider: record.provider,
            promptText: record.promptText,
            responseText: record.responseText,
            // Vendor-measured counts when the Edge rung captured them; the
            // reporter only falls back to the text-length estimate (which
            // cannot see reasoning tokens) when these are absent.
            inputTokens: record.tokensIn,
            outputTokens: record.tokensOut,
            latencyMs: record.latencyMs,
            sessionId,
            scenarioId,
            pattern: scenarioPattern,
            difficulty: scenarioDifficulty,
            scenarioTitle,
          })
        }

      // Run validation, extraction, and silent notes analysis in parallel
      const shouldValidateWithAI =
        scenarioType === "system-design" ||
        (preScreen.hasContent && preScreen.candidateMessageCount >= 1)

      // Problem context for silent notes analysis
      const problemContext = {
        title: scenarioTitle || "Unknown Problem",
        optimalTimeComplexity: efficiencyMetrics?.optimalTimeComplexity || "O(n)",
        optimalSpaceComplexity: efficiencyMetrics?.optimalSpaceComplexity || "O(1)",
        criticalEdgeCases: ["empty input", "single element", "null values"],
        scenarioType: scenarioType || "dsa",
        // The analyzer's prompt has always asked for "stated O(x) but actual is
        // O(y)" and was never given anything to determine the actual from. It
        // received the OPTIMAL complexity, which answers a different question:
        // whether the candidate matched the ideal, not whether they described
        // their own solution correctly. Without this the model either guessed
        // or restated the overclaim check that buildComplexitySilentNotes
        // already performs deterministically.
        candidateCode: code,
      }

      const [
        aiValidation,
        extractedEvidence,
        silentNotesAnalysis,
        bugfixSemanticScores,
        reviewedLab,
      ] = await Promise.all([
        !guidedConfig && shouldValidateWithAI
          ? validateConversationEdge(
              transcriptMessages,
              code,
              efficiencyMetrics
                ? {
                    time: efficiencyMetrics.estimatedTimeComplexity,
                    space: efficiencyMetrics.estimatedSpaceComplexity,
                  }
                : null,
              trackEdgeSpend("feedback-validation")
            ).catch((error) => {
              // A degraded provider silently swaps in neutral defaults, which
              // changes the score the user is shown. Without a log this is
              // indistinguishable from a genuinely neutral session.
              logger.error("[Streaming Feedback] Conversation validation failed", {
                scenarioType,
                error,
              })
              return getDefaultValidation()
            })
          : Promise.resolve(getDefaultValidation()),
        !guidedConfig && transcriptMessages.length > 0
          ? extractConversationEvidenceEdge(
              transcriptMessages,
              problemContext,
              trackEdgeSpend("feedback-extraction")
            ).catch((error) => {
              logger.error("[Streaming Feedback] Evidence extraction failed", {
                scenarioType,
                error,
              })
              return null
            })
          : Promise.resolve(null),
        // Generate silent notes if we don't have existing ones and have transcript
        !guidedConfig && !existingSilentNotes?.length && transcriptMessages.length >= 2
          ? analyzeTranscriptForMistakesEdge(
              transcriptMessages.map((m) => ({
                role: m.role,
                content: m.content,
              })),
              problemContext,
              trackEdgeSpend("feedback-transcript-analysis")
            ).catch((error) => {
              // Degrades the feedback rather than the score, so warn rather than
              // error, but it still needs to leave the Edge log.
              logger.warn("[Streaming Feedback] Silent notes analysis failed", {
                scenarioType,
                error,
              })
              return { silentNotes: [], analysisMetadata: null }
            })
          : Promise.resolve({ silentNotes: existingSilentNotes || [], analysisMetadata: null }),
        scenarioType === "bugfix" &&
        bugfixEvidenceSummary &&
        bugfixScoreBreakdownPreSemantic &&
        hasCandidateTurn
          ? scoreBugfixSemantics(
              {
                deterministicSubScores: bugfixScoreBreakdownPreSemantic,
                evidenceSummary: bugfixEvidenceSummary,
                rootCauseRubric:
                  sealedRubric ??
                  (Array.isArray(bugfixRootCauseRubric) ? bugfixRootCauseRubric : []),
                bugDescription:
                  sealedGroundTruth ??
                  (typeof bugfixGroundTruth === "string" ? bugfixGroundTruth : ""),
                agentReviewRubric: sealedAgentReviewRubric,
                // The transcript is now the ONLY place a candidate states their
                // hypothesis, root cause, and prevention (the three textareas that
                // used to carry them are gone). A hypothesis is stated EARLY, so the
                // last-10-messages window would routinely cut off the very evidence
                // hypothesisQuality is scored on. Send the whole conversation.
                workspaceEvidence,
                conversationExcerpt:
                  fullAttributedTranscript ??
                  fitTranscript(
                    transcriptMessages
                      .map((m) => `${m.role.toUpperCase()}: ${m.content}`)
                      .join("\n\n")
                  ),
              },
              trackEdgeSpend("bugfix-scoring")
            ).catch((error) => {
              // NEUTRAL is reserved for "the scorer itself was unavailable", which
              // is exactly this branch. Log it so a persistently broken scorer is
              // distinguishable from sessions that genuinely earned neutral.
              logger.error("[Streaming Feedback] Bugfix semantic scorer failed", {
                scenarioId,
                error,
              })
              return BUGFIX_SEMANTIC_NEUTRAL
            })
          : // No candidate turn is EARNED silence (hypothesis/root cause/prevention
            // provably never stated) — score those dimensions low. NEUTRAL stays
            // reserved for "the scorer itself was unavailable".
            Promise.resolve(
              scenarioType === "bugfix" && bugfixEvidenceSummary && !hasCandidateTurn
                ? // A silent candidate never questioned the agent's claims either.
                  sealedAgentReviewRubric
                  ? { ...BUGFIX_SEMANTIC_SILENT, agentReviewQuality: 10 }
                  : BUGFIX_SEMANTIC_SILENT
                : BUGFIX_SEMANTIC_NEUTRAL
            ),
        guidedConfig && guidedLabAssessment
          ? reviewLabAssessment(
              guidedConfig,
              guidedLabAssessment,
              [sealedGroundTruth ?? "", ...(sealedRubric ?? [])].join("\n"),
              trackEdgeSpend("bugfix-scoring")
            )
          : Promise.resolve(null),
      ])
      guidedLabAssessment = reviewedLab

      // Use generated silent notes or existing ones
      const finalSilentNotes = silentNotesAnalysis.silentNotes || existingSilentNotes || []
      if (silentNotesAnalysis.analysisMetadata) {
        logger.debug("[Streaming Feedback] Silent notes generated", {
          count: finalSilentNotes.length,
          algorithmicDetections: silentNotesAnalysis.analysisMetadata.algorithmicDetections,
          semanticDetections: silentNotesAnalysis.analysisMetadata.semanticDetections,
        })
      }

      // Reconcile evidence - extracted evidence overrides AI when it finds concrete quotes
      if (extractedEvidence) {
        if (extractedEvidence.approach.explained) {
          aiValidation.approachExplained = true
        }
        if (extractedEvidence.timeComplexity.mentioned) {
          aiValidation.complexityDiscussed = true
          if (extractedEvidence.timeComplexity.isCorrect !== undefined) {
            aiValidation.complexityAccurate = extractedEvidence.timeComplexity.isCorrect
          }
        }
        if (extractedEvidence.edgeCases.mentionedByCandidate.length > 0) {
          aiValidation.edgeCasesConsidered = true
        }
      }

      // ========================================
      // PHASE 3: Calculate Final Scores
      // ========================================
      // Note: extractedEvidence is already merged into aiValidation above
      if (bugfixEvidenceSummary) {
        bugfixEvidenceSummary = applyRootCauseAssessment(
          bugfixEvidenceSummary,
          bugfixSemanticScores,
          transcriptMessages
            .filter((message) => message.role === "user")
            .map((message) => message.content)
        )
      }
      const bugfixScoreBreakdown: BugfixScoreBreakdown | null = bugfixEvidenceSummary
        ? calculateBugfixEvidenceScore(bugfixEvidenceSummary, {
            difficulty: scenarioDifficulty || "medium",
            semanticOverrides: {
              ...bugfixSemanticScores,
              // Only rounds with an agent-review rubric asked for this; ignore a volunteered value.
              agentReviewQuality: sealedAgentReviewRubric
                ? bugfixSemanticScores.agentReviewQuality
                : undefined,
              // A quote we could not verify must not become a confident judgment.
              rootCauseAccuracy:
                hasCandidateTurn && bugfixEvidenceSummary.rootCauseAssessment?.status !== "observed"
                  ? 50
                  : bugfixSemanticScores.rootCauseAccuracy,
            },
            // This breakdown REPLACES the capped scorer output below, so the
            // integrity signals have to be applied here too or bugfix sessions
            // escape them entirely.
            integrity: {
              isCoherent: aiValidation.isCoherent,
              responsesRelevant: aiValidation.responsesRelevant,
            },
          })
        : null

      const validatedScores = calculateValidatedScores(
        passRate,
        efficiencyMetrics,
        preScreen,
        aiValidation,
        scenarioType,
        code,
        null // Evidence already merged into aiValidation
      )

      if (hasBlindCopying && scenarioType !== "system-design") {
        validatedScores.understanding = Math.max(30, validatedScores.understanding - 25)
      }

      let finalScores = applyScoreFloors(
        validatedScores,
        passRate,
        sanitizeEfficiencyScore(efficiencyMetrics?.efficiencyScore),
        aiValidation
      )

      if (bugfixScoreBreakdown) {
        finalScores = {
          ...mapBugfixScoreToFeedbackScores(bugfixScoreBreakdown),
          silentSolution: finalScores.silentSolution,
        }
      }

      if (guidedLabAssessment) {
        finalScores = {
          ...finalScores,
          understanding: 0,
          problemSolving: 0,
          codeQuality: 0,
          communication: 0,
          overall: Math.round(passRate),
        }
      }

      // Send refined scores
      await sendEvent("refined_scores", {
        understanding: finalScores.understanding,
        problemSolving: finalScores.problemSolving,
        codeQuality: finalScores.codeQuality,
        communication: finalScores.communication,
        overall: finalScores.overall,
      })

      // ========================================
      // PHASE 4: Generate AI Feedback
      // ========================================
      await sendEvent("phase", {
        phase: "generating",
        message: "Generating personalized feedback...",
      })

      const systemInstruction = buildSystemInstruction(scenarioType)
      const prompt =
        workspaceEvidence +
        (fullAttributedTranscript
          ? `\nFULL ATTRIBUTED CONVERSATION:\n${fullAttributedTranscript}\n`
          : "") +
        buildPrompt({
          scenarioTitle,
          scenarioType,
          passRate,
          finalScores: finalScores as unknown as Record<string, number>,
          aiValidation: aiValidation as unknown as Record<string, unknown>,
          extractedEvidence,
          bugfixEvidenceSummary,
          bugfixScoreBreakdown,
          bugfixSemanticScores,
          bugfixRootCause,
          bugfixPrevention,
          // Legacy scenarios: the sealed rubric (client stopped posting it). Packs:
          // sealedLegacyRubric is null, so the client-sent generic pack rubric is used.
          bugfixRootCauseRubric:
            sealedLegacyRubric ??
            (Array.isArray(bugfixRootCauseRubric) ? bugfixRootCauseRubric : []),
          bugfixFixTradeoffs: sealedFixTradeoffs,
          silentNotes: finalSilentNotes,
          code,
          language,
          efficiencyMetrics,
          testsPassed,
          testsTotal,
          submissionEffort: {
            elapsedSeconds: Number(elapsedTimeSeconds),
            candidateMessageCount,
            noFixSubmitted: bugfixNoFix,
          },
        })

      const bugfixPostSessionReport =
        bugfixEvidenceSummary && bugfixScoreBreakdown
          ? buildBugfixPostSessionReport({
              evidence: bugfixEvidenceSummary,
              score: bugfixScoreBreakdown,
              rootCauseText: typeof bugfixRootCause === "string" ? bugfixRootCause : undefined,
              preventionText: typeof bugfixPrevention === "string" ? bugfixPrevention : undefined,
            })
          : undefined

      // Save the finalized score and exact narrative prompts before attempting
      // the inline generation. The worker can reclaim the lease if this stream
      // process disappears, or retry immediately when generation throws.
      if (persistTarget && !guidedConfig) {
        scoreSnapshotSaved = await persistServerSide({
          outcome: "score_ready",
          sessionId: persistTarget.sessionId,
          userId: persistTarget.userId,
          scores: {
            understanding: finalScores.understanding,
            problemSolving: finalScores.problemSolving,
            codeQuality: finalScores.codeQuality,
            communication: finalScores.communication,
            overall: finalScores.overall,
          },
          systemPrompt: systemInstruction,
          userPrompt: prompt,
          scenarioType: scenarioType || "dsa",
          scenarioTitle: scenarioTitle || "Unknown",
          scenarioId,
          silentNotes: finalSilentNotes,
          bugfixEvidenceSummary: bugfixEvidenceSummary ?? null,
          bugfixScoreBreakdown: bugfixScoreBreakdown ?? null,
          bugfixPostSessionReport: bugfixPostSessionReport ?? null,
        })
        if (scoreSnapshotSaved) {
          await sendEvent("score_saved", {
            understanding: finalScores.understanding,
            problemSolving: finalScores.problemSolving,
            codeQuality: finalScores.codeQuality,
            communication: finalScores.communication,
            overall: finalScores.overall,
          })
        }
      }

      const aiResponse: import("@/lib/ai-providers-edge").EdgeAIResponse = guidedLabAssessment
        ? {
            text: "Guided lab review. Repairs are assessed from recorded workspace checks; reasoning feedback is shown by phase. This practice does not contribute to interview readiness.",
            provider: "openai" as const,
            latencyMs: 0,
          }
        : await generateFeedbackResponseEdge(systemInstruction, prompt)

      const feedback = aiResponse.text

      // Record the spend. This runtime cannot reach Firebase Admin, so without
      // this the platform's most expensive AI call was invisible to the admin
      // dashboard AND to the per-user budget cap that reads the same records.
      // Fire-and-forget by design: accounting must never delay or break the
      // feedback the user is waiting on.
      if (!guidedLabAssessment)
        reportEdgeUsageInBackground({
          userId: authenticatedUserId,
          eventType: "feedback_generation",
          service: "feedback-generation",
          provider: aiResponse.provider,
          promptText: `${systemInstruction}\n${prompt}`,
          responseText: feedback,
          // Vendor-measured counts (reasoning tokens included) when the Edge
          // rung captured them; absent means the reporter estimates from text.
          inputTokens: aiResponse.tokensIn,
          outputTokens: aiResponse.tokensOut,
          latencyMs: aiResponse.latencyMs,
          sessionId,
          scenarioId,
          pattern: scenarioPattern,
          difficulty: scenarioDifficulty,
          scenarioTitle,
        })

      // Parse sections
      const parsedSections = parseFeedbackSections(feedback)
      const sections = guidedLabAssessment
        ? summarizeLabFeedback(guidedLabAssessment)
        : completeFeedbackSections(parsedSections, {
            rawFeedback: feedback,
            scenarioTitle,
            testsPassed,
            testsTotal,
            overallScore: finalScores.overall,
          })

      // ========================================
      // PHASE 5: Stream Final Results
      // ========================================
      // NO "complete" PHASE FRAME HERE, deliberately. One used to be sent at this
      // point, before the `feedback` payload below and before `done`. On the client
      // "complete" is the terminal state, so the loading gate in app/interview/page.tsx
      // went false while the payload was still in flight and the persist round trip
      // had not started: the scoring view unmounted, the empty results view flashed,
      // and then the client's own "persisting" phase remounted the loader with the
      // ring reset to 0% and the elapsed timer back to 0s. Every successful run.
      // The client sets "complete" itself once the results are genuinely
      // renderable (lib/hooks/use-streaming-feedback.ts), which is the only moment
      // that word is true.

      const finalScoresPayload = {
        understanding: finalScores.understanding,
        problemSolving: finalScores.problemSolving,
        codeQuality: finalScores.codeQuality,
        communication: finalScores.communication,
        overall: finalScores.overall,
      }

      await sendEvent("feedback", {
        raw: feedback,
        tldr: sections.tldr || "",
        whatWorked: sections.whatWorked || [],
        fixNext: sections.fixNext || [],
        actionPlan: sections.actionPlan || [],
        silentNotes: finalSilentNotes,
        bugfixEvidenceSummary,
        bugfixScoreBreakdown,
        bugfixPostSessionReport,
        guidedLabAssessment,
        scores: finalScoresPayload,
      })

      await sendEvent("done", { success: true })

      // Persist the finished result server-side, AFTER the frames so a live
      // client is never delayed by the persist round-trip. If the tab is gone
      // the frames above were silent no-ops and this write is the only thing
      // standing between the user and a permanently unscored session. The
      // payload mirrors the client's own persist call byte-for-byte except
      // source, so the idempotency guard arbitrates the race.
      if (persistTarget) {
        await persistServerSide({
          sessionId: persistTarget.sessionId,
          userId: persistTarget.userId,
          scores: finalScoresPayload,
          feedback: {
            raw: feedback,
            tldr: sections.tldr || "",
            whatWorked: sections.whatWorked || [],
            fixNext: sections.fixNext || [],
            actionPlan: sections.actionPlan || [],
          },
          silentNotes: finalSilentNotes || [],
          bugfixEvidenceSummary: bugfixEvidenceSummary ?? null,
          bugfixScoreBreakdown: bugfixScoreBreakdown ?? null,
          bugfixPostSessionReport: bugfixPostSessionReport ?? null,
          guidedLabAssessment,
          testsPassed,
          testsTotal,
          timeSpentMinutes: Math.round((Number(elapsedTimeSeconds) || 0) / 60),
          hintsUsed: Number(hintsUsed) || 0,
          difficulty: scenarioDifficulty || "medium",
          scenarioType: scenarioType || "dsa",
          scenarioTitle: scenarioTitle || "Unknown",
          scenarioId,
          scenarioPattern,
          conversationTranscript,
          efficiencyMetrics,
          source: "server",
        })
      }
    } catch (error) {
      // Terminal failure: the user has just finished a full interview and will get
      // no feedback at all. This was console-only, so the most user-visible failure
      // in the product produced no durable signal anywhere.
      logger.error("[Streaming Feedback] Feedback generation failed", {
        scenarioId: loggedScenarioId,
        scenarioType: loggedScenarioType,
        error,
      })
      if (scoreSnapshotSaved && persistTarget) {
        await persistServerSide({
          outcome: "generation_failed",
          sessionId: persistTarget.sessionId,
          userId: persistTarget.userId,
          errorMessage:
            error instanceof Error ? error.message.slice(0, 500) : "Feedback generation failed",
        })
        await sendEvent("queued", {
          message: "Your score is ready. Written feedback is taking longer than expected.",
        })
      } else {
        await sendEvent("error", {
          message: error instanceof Error ? error.message : "Failed to generate feedback",
        })
      }
      // If there is no score-ready job to recover from, keep the old terminal
      // failure path. A saved score remains queued and is retried by the worker.
      if (persistTarget && !scoreSnapshotSaved) {
        await persistServerSide({
          outcome: "failed",
          sessionId: persistTarget.sessionId,
          userId: persistTarget.userId,
          errorMessage:
            error instanceof Error ? error.message.slice(0, 500) : "Feedback generation failed",
        })
      }
    } finally {
      stopHeartbeat()
      await writeQueue
      try {
        await writer.close()
      } catch {
        // Already closed/errored because the client went away; nothing to do.
      }
    }
  }

  // Start processing without awaiting so the stream response returns
  // immediately. waitUntil keeps the invocation alive after a client
  // disconnect; without it Vercel may end the function when the response
  // stream is canceled, which is exactly the window that orphaned sessions.
  const processing = processRequest()
  try {
    waitUntil(processing)
  } catch {
    // Outside a Vercel request context (next dev, tests) the promise is
    // already running; there is just no runtime to pin it to.
  }

  // Return the stream immediately
  return new Response(stream.readable, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  })
}

function buildSystemInstruction(scenarioType: string): string {
  const baseRules = `
IMPORTANT: Scores are PRE-CALCULATED. Reference them in your feedback. Focus on actionable narrative.

RULES:
- ~200 words max. Be concise.
- Focus on actionable improvements.
- Be specific - reference actual code/conversation.
`

  if (scenarioType === "system-design") {
    return `You are a senior system design interviewer. Be direct and specific.
${baseRules}

FORMAT:
**TL;DR** – One sentence.
**Score Snapshot** (use PRE-CALCULATED SCORES)
**What Worked** – 2-3 specific strengths with evidence
**Fix Next** – 2-3 specific improvements
**Action Plan** – 3 concrete next steps
`
  }

  if (scenarioType === "bugfix") {
    return `You are a senior debugging interviewer. Be direct, evidence-based, and specific.
${baseRules}

FORMAT:
**TL;DR** – One sentence.
**Debugging Score Snapshot** (use PRE-CALCULATED SCORES)
**What Worked** – 2-3 specific strengths with evidence from files, tests, or notes
**Fix Next** – 2-3 concrete debugging process improvements
**Action Plan** – 3 concrete next debugging habits
`
  }

  return `You are a senior technical interviewer. Be honest about gaps but recognize achievements.
${baseRules}

FORMAT:
**TL;DR** – One sentence.
**Score Snapshot** (use PRE-CALCULATED SCORES)
**What Worked** – 2-3 specific strengths with evidence
**Fix Next** – 2-3 specific improvements
**Action Plan** – 3 concrete next steps
`
}

function buildPrompt(data: {
  scenarioTitle: string
  scenarioType: string
  passRate: number
  finalScores: Record<string, number>
  aiValidation: Record<string, unknown>
  extractedEvidence?: unknown
  bugfixEvidenceSummary?: BugfixEvidenceSummary | null
  bugfixScoreBreakdown?: BugfixScoreBreakdown | null
  bugfixSemanticScores?: Record<string, unknown> | null
  bugfixRootCause?: unknown
  bugfixPrevention?: unknown
  bugfixRootCauseRubric?: string[]
  bugfixFixTradeoffs?: string
  silentNotes: unknown[]
  code: string
  language: string
  efficiencyMetrics?: Record<string, unknown>
  testsPassed: number
  testsTotal: number
  submissionEffort?: SubmissionEffort
}): string {
  const {
    scenarioTitle,
    scenarioType,
    passRate,
    finalScores,
    aiValidation,
    extractedEvidence,
    bugfixEvidenceSummary,
    bugfixScoreBreakdown,
    bugfixSemanticScores,
    bugfixRootCause,
    bugfixPrevention,
    bugfixRootCauseRubric,
    bugfixFixTradeoffs,
    silentNotes,
    code,
    language,
    efficiencyMetrics,
    testsPassed,
    testsTotal,
    submissionEffort,
  } = data

  const evidenceSummary = extractedEvidence
    ? buildEvidenceSummary(extractedEvidence as Parameters<typeof buildEvidenceSummary>[0])
    : ""
  const silentNotesContext = buildSilentNotesContext(
    silentNotes as Parameters<typeof buildSilentNotesContext>[0]
  )
  const bugfixEvidenceContext =
    scenarioType === "bugfix" && bugfixEvidenceSummary && bugfixScoreBreakdown
      ? buildBugfixEvidenceContext({
          summary: bugfixEvidenceSummary,
          score: bugfixScoreBreakdown,
          rootCause: typeof bugfixRootCause === "string" ? bugfixRootCause : "",
          prevention: typeof bugfixPrevention === "string" ? bugfixPrevention : "",
          rubric: bugfixRootCauseRubric || [],
          semanticRationale: (bugfixSemanticScores?.scoringRationale as string) || "",
        })
      : ""

  return `Generate specific, actionable interview feedback.

PROBLEM: ${scenarioTitle} (${scenarioType?.toUpperCase() || "DSA"})
${submissionEffort ? buildSubmissionEffortNotice(submissionEffort) : ""}

TEST RESULTS: ${testsPassed}/${testsTotal} passed (${Math.round(passRate)}%)

PRE-CALCULATED SCORES (use exactly):
${
  scenarioType === "system-design"
    ? `- Requirements: ${finalScores.understanding}/100
- Architecture: ${finalScores.problemSolving}/100
- Scalability: ${finalScores.codeQuality}/100
- Communication: ${finalScores.communication}/100`
    : scenarioType === "bugfix"
      ? `- Investigation: ${finalScores.understanding}/100
- Debugging Process: ${finalScores.problemSolving}/100
- Fix Quality: ${finalScores.codeQuality}/100
- Communication: ${finalScores.communication}/100`
      : `- Understanding: ${finalScores.understanding}/100
- Problem-Solving: ${finalScores.problemSolving}/100
- Code Quality: ${finalScores.codeQuality}/100
- Communication: ${finalScores.communication}/100`
}
- Overall: ${finalScores.overall}/100

COMMUNICATION:
- Approach explained: ${(aiValidation as Record<string, unknown>).approachExplained ? "YES" : "NO"}
- Complexity discussed: ${(aiValidation as Record<string, unknown>).complexityDiscussed ? "YES" : "NO"}

${evidenceSummary ? `EVIDENCE FROM CONVERSATION:\n${evidenceSummary}\n` : ""}
${bugfixEvidenceContext}
${scenarioType === "bugfix" && bugfixFixTradeoffs ? `FIX TRADE-OFF REVIEW (server-supplied; assess the submitted code):\n${bugfixFixTradeoffs}\n` : ""}
${silentNotesContext}

CODE (${language || "javascript"}):
\`\`\`
${code?.slice(0, bugfixFixTradeoffs ? MAX_CODE_CHARS : 1500) || "[No code]"}
\`\`\`
${bugfixFixTradeoffs && code.length >= MAX_CODE_CHARS ? "[CODE TRUNCATED at the input limit; efficiency is unverified. Do not assume unseen code is correct or efficient.]" : ""}

${
  efficiencyMetrics
    ? `
COMPLEXITY:
- Time: ${(efficiencyMetrics as Record<string, unknown>).estimatedTimeComplexity || "N/A"}
- Space: ${(efficiencyMetrics as Record<string, unknown>).estimatedSpaceComplexity || "N/A"}
`
    : ""
}

CRITICAL: Be SPECIFIC. Reference actual code patterns, conversation quotes, or test failures.
Do NOT give generic advice. Make it clear you analyzed THIS session.`
}

function mapBugfixScoreToFeedbackScores(score: BugfixScoreBreakdown) {
  // Category projection lives in lib/bugfix so the streaming and fallback paths agree.
  // Each of the 11 dimensions has exactly one home there (no double-count, none dropped).
  return { ...mapBugfixBreakdownToCategoryScores(score), overall: score.overall }
}

function buildBugfixEvidenceContext(params: {
  summary: BugfixEvidenceSummary
  score: BugfixScoreBreakdown
  rootCause: string
  prevention: string
  rubric: string[]
  semanticRationale: string
}): string {
  const { summary, score, rootCause, prevention, rubric, semanticRationale } = params

  return `
BUGFIX SESSION EVIDENCE:
- Reproduced before editing: ${summary.reproducedBeforeEditing ? "YES" : "NO"}
- Files inspected: ${summary.inspectedFiles.join(", ") || "none recorded"}
- Tests/docs inspected: ${summary.inspectedTestOrDocs.join(", ") || "none recorded"}
- Edited files: ${summary.editedFiles.join(", ") || "none recorded"}
- Over-edited files: ${summary.overEditedFiles.join(", ") || "none"}
- Visible test runs: ${summary.visibleTestsRun}
- Final pass rate: ${Math.round(summary.finalPassRate)}%
- Hypotheses captured: ${summary.hypothesisCount}
- Root cause & prevention: the candidate states these to the interviewer in the CONVERSATION TRANSCRIPT below, not a form. The semantic scorer judged them from the transcript — see the rationale and the Root Cause Understanding / Regression Prevention scores below.
- AI partner uses: ${summary.aiPartnerUseCount}
- AI shortcut requests: ${summary.aiShortcutCount}

ROOT CAUSE RUBRIC (expected criteria):
${rubric.map((r, i) => `  ${i + 1}. ${r}`).join("\n")}

${rootCause.trim() ? `CANDIDATE ROOT CAUSE (legacy notes field): "${rootCause}"\n` : ""}${prevention.trim() ? `CANDIDATE PREVENTION (legacy notes field): "${prevention}"\n` : ""}SEMANTIC SCORING RATIONALE: "${semanticRationale}"

BUGFIX SCORE BREAKDOWN:
- Reproduction Discipline: ${score.reproductionDiscipline}/100
- Codebase Navigation: ${score.codebaseNavigation}/100
- Evidence Gathering: ${score.evidenceGathering}/100
- Hypothesis Quality: ${score.hypothesisQuality}/100
- Minimal Fix Quality: ${score.minimalFixQuality}/100
- Verification Discipline: ${score.verificationDiscipline}/100
- Over-Edit Control: ${score.overEditControl}/100
- Root Cause Understanding: ${score.rootCauseUnderstanding}/100
- Regression Prevention: ${score.regressionPrevention}/100
- AI Collaboration Quality: ${score.aiCollaborationQuality}/100
`
}
