/**
 * /api/feedback/stream was gated by verifyAuthEdge alone — no rate limit, no
 * quota check, no budget check — while making up to five AI calls per request
 * at high reasoning effort, on the path that serves every scenario type except
 * system design.
 *
 * These tests pin the two bounds that close it: a request rate limit, and caps
 * on the caller-controlled text that reaches those AI calls.
 */

import { beforeEach, afterEach, describe, expect, it, vi } from "vitest"
import type { NextRequest } from "next/server"
import { buildSessionContext } from "@/lib/interview/session-context/snapshot"

const mocks = vi.hoisted(() => ({
  verifyAuthEdge: vi.fn(),
  generateFeedbackResponseEdge: vi.fn(),
  generateAIResponseEdge: vi.fn(),
  validateConversationEdge: vi.fn(),
  extractConversationEvidenceEdge: vi.fn(),
  analyzeTranscriptForMistakesEdge: vi.fn(),
  reportEdgeUsageInBackground: vi.fn(),
  enforceFeedbackStreamRateLimit: vi.fn(),
  loggerWarn: vi.fn(),
}))

vi.mock("@/lib/auth-edge", () => ({ verifyAuthEdge: mocks.verifyAuthEdge }))

vi.mock("@/lib/ai-providers-edge", () => ({
  generateFeedbackResponseEdge: mocks.generateFeedbackResponseEdge,
  generateAIResponseEdge: mocks.generateAIResponseEdge,
  validateConversationEdge: mocks.validateConversationEdge,
  extractConversationEvidenceEdge: mocks.extractConversationEvidenceEdge,
}))

vi.mock("@/lib/feedback/transcript-analysis-edge", () => ({
  analyzeTranscriptForMistakesEdge: mocks.analyzeTranscriptForMistakesEdge,
}))

vi.mock("@/lib/usage/edge-reporter", () => ({
  reportEdgeUsageInBackground: mocks.reportEdgeUsageInBackground,
}))

vi.mock("@/lib/rate-limiting/enforce", () => ({
  enforceFeedbackStreamRateLimit: mocks.enforceFeedbackStreamRateLimit,
}))

vi.mock("@/lib/logger", () => ({
  logger: { debug: vi.fn(), info: vi.fn(), warn: mocks.loggerWarn, error: vi.fn() },
}))

const USER_ID = "user-under-test"

function makeRequest(body: Record<string, unknown> = {}): NextRequest {
  return {
    headers: new Headers({ authorization: "Bearer token" }),
    json: async () => ({ userId: USER_ID, scenarioType: "dsa", ...body }),
  } as unknown as NextRequest
}

/** Drain an SSE response so background processing settles before assertions. */
async function drain(response: Response): Promise<string> {
  if (!response.body) return ""
  return await new Response(response.body).text()
}

function readSseEvent<T>(stream: string, eventName: string): T {
  const frame = stream
    .split("\n\n")
    .find((candidate) => candidate.startsWith(`event: ${eventName}\n`))
  if (!frame) throw new Error(`Missing SSE event: ${eventName}`)

  const dataLine = frame.split("\n").find((line) => line.startsWith("data: "))
  if (!dataLine) throw new Error(`Missing data for SSE event: ${eventName}`)
  return JSON.parse(dataLine.slice("data: ".length)) as T
}

function installThreeRequestLimit() {
  const requestsByUser = new Map<string, number>()
  mocks.enforceFeedbackStreamRateLimit.mockImplementation(async (userId: string) => {
    const nextCount = (requestsByUser.get(userId) ?? 0) + 1
    requestsByUser.set(userId, nextCount)
    if (nextCount <= 3) return null
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "60" },
    })
  })
}

describe("/api/feedback/stream cost bounds", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    mocks.verifyAuthEdge.mockResolvedValue({ authenticated: true, userId: USER_ID })
    mocks.enforceFeedbackStreamRateLimit.mockResolvedValue(null)
    mocks.validateConversationEdge.mockResolvedValue({
      isCoherent: true,
      responsesRelevant: true,
      approachExplained: false,
      approachQuality: "none",
      complexityDiscussed: false,
      complexityAccurate: false,
      statedComplexity: null,
      questionsAsked: 0,
      questionsAnswered: 0,
      edgeCasesConsidered: false,
      alternativesDiscussed: false,
      communicationScore: 30,
    })
    mocks.extractConversationEvidenceEdge.mockResolvedValue(null)
    mocks.analyzeTranscriptForMistakesEdge.mockResolvedValue({
      silentNotes: [],
      analysisMetadata: null,
    })
    mocks.generateFeedbackResponseEdge.mockResolvedValue({
      text: "**TL;DR** fine.",
      provider: "openai",
      latencyMs: 10,
    })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it("uses sealed fix trade-offs only for the matching debugging scenario", async () => {
    const { POST } = await import("./route")
    for (const scenarioId of ["bugfix-comment-thread-merge", "bugfix-search-race"]) {
      await drain(
        await POST(
          makeRequest({
            scenarioType: "bugfix",
            scenarioId,
            code: "def merge_threads(existing_threads, incoming_threads): pass",
            bugfixFixTradeoffs: "CLIENT-INVENTED-GRADING-RULE",
          })
        )
      )
      const prompt = mocks.generateFeedbackResponseEdge.mock.calls.at(-1)![1] as string
      expect(prompt).not.toContain("CLIENT-INVENTED-GRADING-RULE")
      if (scenarioId === "bugfix-comment-thread-merge") {
        expect(prompt).toContain("FIX TRADE-OFF REVIEW")
        expect(prompt).toContain("O(n + m)")
        expect(prompt).toContain("O(m * (n + m))")
        expect(prompt).toContain("do not change pre-calculated scores")
        expect(prompt).toContain("def merge_threads")
      } else {
        expect(prompt).not.toContain("FIX TRADE-OFF REVIEW")
      }
    }
  })

  it.each([2000, 31_000])(
    "reviews bounded implementation code beyond the old prefix (%i chars)",
    async (size) => {
      const { POST } = await import("./route")
      const code =
        "# padding\n".repeat(Math.ceil(size / 10)) + "\nreturn merged # final implementation"
      await drain(
        await POST(
          makeRequest({
            scenarioType: "bugfix",
            scenarioId: "bugfix-comment-thread-merge",
            code,
          })
        )
      )
      const prompt = mocks.generateFeedbackResponseEdge.mock.calls[0][1] as string
      if (size < 30_000) {
        expect(prompt).toContain("return merged # final implementation")
        expect(prompt).not.toContain("[CODE TRUNCATED")
      } else {
        expect(prompt).not.toContain("return merged # final implementation")
        expect(prompt).toContain("[CODE TRUNCATED")
        expect(prompt).toContain("efficiency is unverified")
      }
    }
  )

  describe("authentication", () => {
    it("keeps Sparra attribution and sends original/current workspace evidence to grading", async () => {
      const sessionContext = buildSessionContext({
        task: { id: "debug", title: "Rollup", type: "bugfix", description: "Reproduce first" },
        workspace: [
          { path: "rollup.py", role: "editable", originalContent: "before", content: "after" },
        ],
        code: "after",
        interviewerMessages: [{ type: "user", message: "I tested the boundary", timestamp: 20 }],
        partnerMessages: [{ type: "ai", message: "Inspect the boundary", timestamp: 10 }],
      })
      const { POST } = await import("./route")
      await drain(
        await POST(
          makeRequest({
            code: "after",
            sessionContext,
            conversationTranscript: sessionContext.timeline,
          })
        )
      )
      expect(mocks.validateConversationEdge.mock.calls[0][0]).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ role: "ai_partner", content: "Inspect the boundary" }),
        ])
      )
      const prompt = mocks.generateFeedbackResponseEdge.mock.calls[0][1]
      expect(prompt).toContain('"originalContent":"before"')
      expect(prompt).toContain('"content":"after"')
      expect(prompt).toContain("AI_PARTNER to=partner")
    })
    it("refuses an unauthenticated caller before any AI call", async () => {
      mocks.verifyAuthEdge.mockResolvedValue({ authenticated: false })
      const { POST } = await import("./route")

      const response = await POST(makeRequest())

      expect(response.status).toBe(401)
      expect(mocks.generateFeedbackResponseEdge).not.toHaveBeenCalled()
    })
  })

  describe("test evidence", () => {
    it("scores judged rows consistently rather than trusting contradictory aggregate counts", async () => {
      const { POST } = await import("./route")
      const base = {
        code: "function solve(values) { return values.filter(value => value > 0) }",
        language: "javascript",
        scenarioTitle: "Filter values",
      }
      const fromRows = await drain(
        await POST(
          makeRequest({
            ...base,
            testsPassed: 1,
            testsTotal: 1,
            testResults: [
              { passed: true },
              {
                passed: false,
                error: "Code execution timed out",
                failureKind: "candidate-timeout",
              },
              { passed: false, error: "Runtime startup timed out", failureKind: "service" },
            ],
          })
        )
      )
      const fromCounts = await drain(
        await POST(makeRequest({ ...base, testsPassed: 1, testsTotal: 2 }))
      )
      expect(readSseEvent(fromRows, "refined_scores")).toEqual(
        readSseEvent(fromCounts, "refined_scores")
      )
    })

    it("rejects malformed test evidence before generating feedback", async () => {
      const { POST } = await import("./route")
      const stream = await drain(await POST(makeRequest({ testResults: [null] })))
      expect(readSseEvent<{ message: string }>(stream, "error").message).toBe(
        "Invalid test results"
      )
      expect(mocks.generateFeedbackResponseEdge).not.toHaveBeenCalled()
    })
  })

  describe("no-effort submissions", () => {
    // Replays the 2026-12-07 session: 36 seconds, one test run on the starter code (15/26),
    // no edit, no message, submit. It scored 39 and the report praised the baseline run.
    const noEffortSession = {
      scenarioType: "bugfix",
      scenarioId: "bugfix-search-race",
      scenarioTitle: "Search race",
      code: "def search(): pass",
      language: "python",
      testsPassed: 15,
      testsTotal: 26,
      elapsedTimeSeconds: 36,
      conversationTranscript: [],
      bugfixExpectedTouchedFiles: ["app/search.py"],
      bugfixEvidenceEvents: [
        { type: "session_started", timestamp: 1 },
        { type: "file_opened", filePath: "app/main.py", fileRole: "editable", timestamp: 2 },
        {
          type: "test_run",
          testSummary: { total: 26, passed: 15, failed: 11, passRate: (15 / 26) * 100 },
          timestamp: 3,
        },
      ],
    }

    it("caps the first and the refined score at the no-fix ceiling", async () => {
      const { POST } = await import("./route")
      const stream = await drain(await POST(makeRequest(noEffortSession)))
      expect(readSseEvent<{ overall: number }>(stream, "scores").overall).toBeLessThanOrEqual(20)
      expect(
        readSseEvent<{ overall: number }>(stream, "refined_scores").overall
      ).toBeLessThanOrEqual(20)
    })

    it("tells the feedback model to call out submitting without talking or fixing", async () => {
      const { POST } = await import("./route")
      await drain(await POST(makeRequest(noEffortSession)))
      const prompt = mocks.generateFeedbackResponseEdge.mock.calls.at(-1)![1] as string
      expect(prompt).toContain("SUBMISSION EFFORT")
      expect(prompt).toContain(
        "You submitted after 36 seconds without changing any code or saying anything to the interviewer."
      )
      expect(prompt).toContain("Every passing test came from the starter code")
    })
  })

  describe("stream heartbeat", () => {
    it("keeps the SSE connection active while feedback generation is idle", async () => {
      vi.useFakeTimers()
      let resolveFeedback:
        | ((value: { text: string; provider: string; latencyMs: number }) => void)
        | undefined
      mocks.generateFeedbackResponseEdge.mockReturnValue(
        new Promise((resolve) => {
          resolveFeedback = resolve
        })
      )

      try {
        const { POST } = await import("./route")
        const response = await POST(makeRequest())
        const streamPromise = drain(response)

        await vi.advanceTimersByTimeAsync(10_000)
        resolveFeedback?.({ text: "**TL;DR** fine.", provider: "openai", latencyMs: 10 })

        const stream = await streamPromise
        expect(stream).toContain(": heartbeat\n\n")
      } finally {
        vi.useRealTimers()
      }
    })
  })

  describe("rate limiting", () => {
    it("rejects the fourth request in a minute with 429 and Retry-After", async () => {
      installThreeRequestLimit()
      const { POST } = await import("./route")

      for (let i = 0; i < 3; i++) {
        const ok = await POST(makeRequest())
        expect(ok.status).toBe(200)
        await drain(ok)
      }

      const blocked = await POST(makeRequest())

      expect(blocked.status).toBe(429)
      expect(blocked.headers.get("Retry-After")).toBe("60")
      const body = (await blocked.json()) as { retryAfter: number }
      expect(body.retryAfter).toBe(60)
    })

    it("spends nothing on a rate-limited request", async () => {
      installThreeRequestLimit()
      const { POST } = await import("./route")

      for (let i = 0; i < 3; i++) await drain(await POST(makeRequest()))
      const callsBefore = mocks.generateFeedbackResponseEdge.mock.calls.length

      await POST(makeRequest())

      // The refusal must happen before the stream opens, so no AI runs and no
      // usage is reported for it.
      expect(mocks.generateFeedbackResponseEdge.mock.calls.length).toBe(callsBefore)
    })

    it("limits per account, so one user cannot exhaust another", async () => {
      installThreeRequestLimit()
      const { POST } = await import("./route")

      for (let i = 0; i < 3; i++) await drain(await POST(makeRequest()))
      expect((await POST(makeRequest())).status).toBe(429)

      mocks.verifyAuthEdge.mockResolvedValue({ authenticated: true, userId: "someone-else" })
      const other = await POST(makeRequest({ userId: "someone-else" }))
      expect(other.status).toBe(200)
      await drain(other)
    })
  })

  describe("global daily spend ceiling", () => {
    const probing = (ceilingExceeded: boolean) => {
      vi.stubEnv("CRON_SECRET", "probe-secret")
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test")
      const probe = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
        ok: true,
        status: 200,
        json: async () => ({ ceilingExceeded, spendToday: 260, ceiling: 250 }),
      }))
      vi.stubGlobal("fetch", probe)
      return probe
    }

    /** A probe that cannot reach our own origin at all. */
    const unreachableProbe = () => {
      vi.stubEnv("CRON_SECRET", "probe-secret")
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test")
      const probe = vi.fn(async () => {
        throw new Error("origin unreachable")
      })
      vi.stubGlobal("fetch", probe)
      return probe
    }

    afterEach(() => {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    })

    it("refuses with 503 when the platform ceiling has been reached", async () => {
      probing(true)
      const { POST } = await import("./route")

      const response = await POST(makeRequest())

      expect(response.status).toBe(503)
      expect((await response.json()).code).toBe("GLOBAL_CAPACITY_LIMIT")
      // The whole point: no AI call happens past the ceiling.
      expect(mocks.generateFeedbackResponseEdge).not.toHaveBeenCalled()
    })

    it("proceeds normally when the ceiling has not been reached", async () => {
      probing(false)
      const { POST } = await import("./route")

      const response = await POST(makeRequest())

      expect(response.status).toBe(200)
      await drain(response)
      expect(mocks.generateFeedbackResponseEdge).toHaveBeenCalled()
    })

    it("caches the verdict so it does not probe on every request", async () => {
      const probe = probing(false)
      const { POST } = await import("./route")

      await drain(await POST(makeRequest()))
      await drain(await POST(makeRequest()))
      await drain(await POST(makeRequest()))

      expect(probe).toHaveBeenCalledTimes(1)
    })

    it("does not deny a finished interview because the probe was unreachable", async () => {
      // The Firestore-error case is already covered fail-closed on the Node
      // side (isGlobalCeilingExceeded returns true, so the probe answers true).
      // What reaches here is "Edge could not reach our own origin", which says
      // nothing about spend, and per-user limits still apply.
      unreachableProbe()
      const { POST } = await import("./route")

      const response = await POST(makeRequest())

      expect(response.status).toBe(200)
      await drain(response)
    })

    it("lifts the refusal as soon as the ceiling clears", async () => {
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date("2026-08-08T12:00:00Z"))
      probing(true)
      const { POST } = await import("./route")

      expect((await POST(makeRequest())).status).toBe(503)

      // A new day's budget, a raised ceiling, a refund: whatever cleared it, the
      // next probe past the TTL is what the user is judged on.
      vi.setSystemTime(new Date("2026-08-08T12:01:01Z"))
      probing(false)

      const afterClearing = await POST(makeRequest())
      expect(afterClearing.status).toBe(200)
      await drain(afterClearing)
    })

    it("stops replaying a refusal it can no longer confirm", async () => {
      // The latch: the cache is only written on a SUCCESSFUL probe, so once the
      // probe starts failing there is nothing left that can clear an "exceeded"
      // verdict. Every user finishing an interview was refused indefinitely.
      vi.useFakeTimers({ toFake: ["Date"] })
      vi.setSystemTime(new Date("2026-08-08T12:00:00Z"))
      probing(true)
      const { POST } = await import("./route")

      expect((await POST(makeRequest())).status).toBe(503)

      unreachableProbe()

      // Inside the grace window a tripped ceiling still holds: a blip in our own
      // origin must not hand out AI spend the ceiling just stopped.
      vi.setSystemTime(new Date("2026-08-08T12:01:01Z"))
      expect((await POST(makeRequest())).status).toBe(503)

      // Past it, the verdict has outlived its evidence and is discarded.
      vi.setSystemTime(new Date("2026-08-08T12:06:00Z"))
      const recovered = await POST(makeRequest())
      expect(recovered.status).toBe(200)
      await drain(recovered)
    })

    it("bounds the probe so a hung origin cannot stall a finished interview", async () => {
      const probe = probing(false)
      const { POST } = await import("./route")

      await drain(await POST(makeRequest()))

      const init = probe.mock.calls[0][1] as RequestInit
      expect(init.signal).toBeInstanceOf(AbortSignal)
      expect((init.signal as AbortSignal).aborted).toBe(false)
    })
  })

  describe("refusal labelling", () => {
    /**
     * A refusal the user can act on has to survive to the user, and the client
     * cannot tell one from another off an HTTP status alone. Every non-OK
     * response therefore carries a machine-readable `code` and a `message`
     * written for the person reading it, the same contract
     * lib/quota-enforcement.ts uses.
     */
    async function refusalBody(response: Response) {
      return (await response.json()) as { code?: string; message?: string }
    }

    it("labels an unauthenticated caller", async () => {
      mocks.verifyAuthEdge.mockResolvedValue({ authenticated: false })
      const { POST } = await import("./route")

      const body = await refusalBody(await POST(makeRequest()))

      expect(body.code).toBe("AUTH_REQUIRED")
      expect(body.message).toContain("sign in")
    })

    it("labels a rate-limited caller", async () => {
      installThreeRequestLimit()
      const { POST } = await import("./route")

      for (let i = 0; i < 3; i++) await drain(await POST(makeRequest()))
      const body = await refusalBody(await POST(makeRequest()))

      expect(body.code).toBe("RATE_LIMITED")
      // Never blame the user for a limit they cannot see, and never imply the
      // interview they just finished was lost.
      expect(body.message).toContain("saved")
    })

    it("labels a platform capacity pause and does not read as a crash", async () => {
      vi.stubEnv("CRON_SECRET", "probe-secret")
      vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://example.test")
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({
          ok: true,
          status: 200,
          json: async () => ({ ceilingExceeded: true }),
        }))
      )
      const { POST } = await import("./route")

      const body = await refusalBody(await POST(makeRequest()))

      expect(body.code).toBe("GLOBAL_CAPACITY_LIMIT")
      expect(body.message).toContain("saved")
      vi.unstubAllGlobals()
    })
  })

  describe("input bounds", () => {
    it("caps the number of transcript messages reaching the AI calls", async () => {
      const { POST } = await import("./route")

      const huge = Array.from({ length: 5_000 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "interviewer",
        content: `message ${i}`,
      }))

      await drain(await POST(makeRequest({ conversationTranscript: huge })))

      const [transcriptSeen] = mocks.validateConversationEdge.mock.calls[0] as [
        Array<{ content: string }>,
      ]
      expect(transcriptSeen.length).toBe(400)
      // Head AND tail survive: the approach is stated first, the complexity
      // discussion last, and both are scored.
      expect(transcriptSeen[0].content).toBe("message 0")
      expect(transcriptSeen[transcriptSeen.length - 1].content).toBe("message 4999")
      expect(mocks.loggerWarn).toHaveBeenCalledWith(
        expect.stringContaining("Transcript exceeded"),
        expect.objectContaining({ received: 5_000, cap: 400 })
      )
    })

    it("caps the length of a single transcript message", async () => {
      const { POST } = await import("./route")

      await drain(
        await POST(
          makeRequest({
            conversationTranscript: [{ role: "user", content: "x".repeat(500_000) }],
          })
        )
      )

      const [transcriptSeen] = mocks.validateConversationEdge.mock.calls[0] as [
        Array<{ content: string }>,
      ]
      expect(transcriptSeen[0].content.length).toBe(4_000)
    })

    it("caps submitted code", async () => {
      const { POST } = await import("./route")

      await drain(
        await POST(
          makeRequest({
            code: "y".repeat(400_000),
            conversationTranscript: [
              { role: "user", content: "I will iterate with a hash map for O(n) time." },
            ],
          })
        )
      )

      const codeSeen = mocks.validateConversationEdge.mock.calls[0][1] as string
      expect(codeSeen.length).toBe(30_000)
    })

    it("leaves a normal-sized session untouched", async () => {
      const { POST } = await import("./route")

      const normal = Array.from({ length: 40 }, (_, i) => ({
        role: i % 2 === 0 ? "user" : "interviewer",
        content: `turn ${i}`,
      }))

      await drain(await POST(makeRequest({ conversationTranscript: normal, code: "return 1" })))

      const [transcriptSeen, codeSeen] = mocks.validateConversationEdge.mock.calls[0] as [
        Array<{ content: string }>,
        string,
      ]
      expect(transcriptSeen.length).toBe(40)
      expect(codeSeen).toBe("return 1")
      expect(mocks.loggerWarn).not.toHaveBeenCalledWith(
        expect.stringContaining("Transcript exceeded"),
        expect.anything()
      )
    })
  })

  describe("semantic scoring integration", () => {
    it("credits the Merge Intervals approach and complexity from the final transcript", async () => {
      mocks.validateConversationEdge.mockResolvedValue({
        isCoherent: true,
        responsesRelevant: true,
        approachExplained: true,
        approachQuality: "good",
        complexityDiscussed: true,
        complexityAccurate: true,
        statedComplexity: "O(n log n) time and O(n) space",
        questionsAsked: 4,
        questionsAnswered: 4,
        edgeCasesConsidered: false,
        alternativesDiscussed: false,
        communicationScore: 75,
      })
      mocks.extractConversationEvidenceEdge.mockResolvedValue({
        approach: {
          explained: true,
          quote:
            "So I'm thinking first, I'll sort the items or intervals. And then I wanna have two case.",
        },
        timeComplexity: {
          mentioned: true,
          value: "O(n log n)",
          isCorrect: true,
        },
        edgeCases: { mentionedByCandidate: [] },
      })

      const transcript = [
        {
          role: "interviewer",
          content:
            "Walk me through the full approach you have in mind, step by step, from input to output.",
        },
        {
          role: "candidate",
          content:
            "So I'm thinking first, I'll sort the items or intervals. And then I wanna have two case. One case where there is overlap, one case where there is not an overlap. And when there is an overlap, I update the previous intervals.",
        },
        {
          role: "interviewer",
          content: "What time and space complexity are you targeting with this approach?",
        },
        {
          role: "candidate",
          content:
            "That would be o n log n and, also, n is the total intervals. And for the space, we end up adding everything potentially. Well yes. And that would make it o n space.",
        },
      ]

      const { POST } = await import("./route")
      const stream = await drain(
        await POST(
          makeRequest({
            scenarioTitle: "Merge Intervals",
            conversationTranscript: transcript,
            code: "def merge(intervals):\n    intervals.sort()\n    return intervals",
            language: "python",
            testsPassed: 5,
            testsTotal: 5,
            testsRanBeforeSubmit: true,
            submittedFromPhase: "testing",
            efficiencyMetrics: {
              efficiencyScore: 98,
              estimatedTimeComplexity: "O(n log n)",
              estimatedSpaceComplexity: "O(n)",
            },
          })
        )
      )

      const scores = readSseEvent<{
        understanding: number
        problemSolving: number
        codeQuality: number
        communication: number
        overall: number
      }>(stream, "refined_scores")

      expect(scores).toEqual({
        understanding: 99,
        problemSolving: 79,
        codeQuality: 99,
        communication: 80,
        overall: 88,
      })

      const [transcriptSeen] = mocks.validateConversationEdge.mock.calls[0] as [
        Array<{ role: string; content: string }>,
      ]
      expect(transcriptSeen.filter((message) => message.role === "user")).toHaveLength(2)
      expect(transcriptSeen[3].content).toContain("o n log n")

      const feedbackPrompt = mocks.generateFeedbackResponseEdge.mock.calls[0][1] as string
      expect(feedbackPrompt).toContain("Approach explained: YES")
      expect(feedbackPrompt).toContain("Complexity discussed: YES")
    })
  })
})

describe("guided lab stream integration", () => {
  beforeEach(() => {
    vi.resetModules()
    vi.clearAllMocks()
    mocks.verifyAuthEdge.mockResolvedValue({ authenticated: true, userId: USER_ID })
    mocks.enforceFeedbackStreamRateLimit.mockResolvedValue(null)
  })
  it("returns phase findings instead of the interview rubric and makes only one model call", async () => {
    const { emptyLabEvidence, appendLabEvidence } =
      await import("@/lib/bugfix/guided-lab/assessment/evidence")
    const { unobservedReview } = await import("@/lib/bugfix/guided-lab/assessment/report")
    const log = {
      ...appendLabEvidence(emptyLabEvidence(), "m2-streak", {
        kind: "message",
        role: "candidate",
        lane: "interviewer",
        text: "The completion-day contract requires finished_at.",
        truncated: false,
      }),
      attemptId: "attempt",
    }
    const review = unobservedReview("m2-streak")
    review.communication = {
      status: "demonstrated",
      feedback: "Explained the date contract.",
      evidenceIds: ["e0"],
    }
    mocks.generateAIResponseEdge.mockResolvedValue({
      text: JSON.stringify({ phases: [review] }),
      provider: "openai",
      latencyMs: 1,
    })
    const { POST } = await import("./route")
    const stream = await drain(
      await POST(
        makeRequest({
          sessionId: "attempt",
          scenarioId: "bugfix-bookclub-reading-streak-workspace",
          scenarioType: "bugfix",
          code: "pass",
          guidedLabEvidence: log,
          testsPassed: 36,
          testsTotal: 36,
        })
      )
    )
    const feedback = readSseEvent<{
      guidedLabAssessment: { phases: Array<{ review: { communication: { status: string } } }> }
      bugfixScoreBreakdown: unknown
      tldr: string
    }>(stream, "feedback")
    expect(feedback.guidedLabAssessment.phases[1].review.communication.status).toBe("demonstrated")
    expect(feedback.bugfixScoreBreakdown).toBeNull()
    expect(feedback.tldr).not.toContain("Interview score")
    expect(mocks.generateAIResponseEdge).toHaveBeenCalledTimes(1)
    expect(mocks.generateFeedbackResponseEdge).not.toHaveBeenCalled()
    expect(mocks.validateConversationEdge).not.toHaveBeenCalled()
    expect(mocks.extractConversationEvidenceEdge).not.toHaveBeenCalled()
  })
  it("rejects evidence from a different attempt before calling a model", async () => {
    const { emptyLabEvidence } = await import("@/lib/bugfix/guided-lab/assessment/evidence")
    const { POST } = await import("./route")
    const stream = await drain(
      await POST(
        makeRequest({
          sessionId: "attempt",
          scenarioId: "bugfix-bookclub-reading-streak-workspace",
          scenarioType: "bugfix",
          guidedLabEvidence: { ...emptyLabEvidence(), attemptId: "another" },
        })
      )
    )
    expect(readSseEvent<{ message: string }>(stream, "error").message).toContain("another attempt")
    expect(mocks.generateAIResponseEdge).not.toHaveBeenCalled()
  })
})
