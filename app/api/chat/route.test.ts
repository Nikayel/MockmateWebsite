import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest, NextResponse } from "next/server"
import { buildSessionContext } from "@/lib/interview/session-context/snapshot"
import { createEmptyTracker } from "@/lib/interview/interview-phases"
import { createHash } from "node:crypto"
import { INTERVIEW_COMPLETION_REPLY } from "@/lib/interview/completion/contract"

vi.mock("@/lib/interview/session-lifecycle/server", () => ({
  claimProactiveNudge: vi.fn(async () => true),
}))

vi.mock("@/lib/rate-limiting", () => ({
  enforceChatRateLimit: vi.fn(),
  enforceAiFeedbackRateLimit: vi.fn(),
  guestChatRateLimit: vi.fn(async () => null),
}))

vi.mock("@/lib/interview/chat/guest-chat-auth", () => ({
  authorizeGuestChatTurn: vi.fn(),
  refundGuestChatTurn: vi.fn(async () => undefined),
}))

vi.mock("@/lib/quota-enforcement", () => ({
  enforceQuota: vi.fn(),
}))

vi.mock("@/lib/ai-providers", () => ({
  generateAIResponse: vi.fn(),
  validateResponseRelevance: vi.fn(),
}))

vi.mock("@/lib/ai-response-feedback/generations", () => ({
  registerResponseGeneration: vi.fn(async () => true),
}))

vi.mock("@/lib/analytics-server", () => ({
  trackAIChatServer: vi.fn(),
}))

vi.mock("@/lib/logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

vi.mock("@/lib/feature-flags", () => ({
  getFlag: vi.fn(),
}))

vi.mock("@/lib/interview/chat-rag-context", () => ({
  buildRAGContext: vi.fn(),
}))

vi.mock("@/lib/interview/response-validation", () => ({
  validateWithRegexRetry: vi.fn(),
  validateSemanticRules: vi.fn(),
}))

vi.mock("@/lib/interview/conversation-extraction", () => ({
  extractConversationState: vi.fn(),
  shouldRunExtraction: vi.fn(),
}))

function createRequest(body: unknown) {
  const request = new NextRequest("http://localhost/api/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
  })
  request.json = async () => body
  return request
}

async function setupMocks() {
  const { enforceChatRateLimit } = await import("@/lib/rate-limiting")
  const { enforceQuota } = await import("@/lib/quota-enforcement")
  const { generateAIResponse, validateResponseRelevance } = await import("@/lib/ai-providers")
  const { trackAIChatServer } = await import("@/lib/analytics-server")
  const { getFlag } = await import("@/lib/feature-flags")
  const { buildRAGContext } = await import("@/lib/interview/chat-rag-context")
  const { validateWithRegexRetry, validateSemanticRules } =
    await import("@/lib/interview/response-validation")

  vi.mocked(enforceChatRateLimit).mockResolvedValue(null)
  vi.mocked(enforceQuota).mockResolvedValue({
    allowed: true,
    tier: "free",
    userId: "user-1",
  })
  vi.mocked(generateAIResponse).mockResolvedValue({
    text: "Mocked assistant reply",
    provider: "gemini-lite",
    latencyMs: 12,
    tokensUsed: 42,
    tokensIn: 30,
    tokensOut: 12,
  })
  vi.mocked(validateResponseRelevance).mockReturnValue({ valid: true, issues: [] })
  vi.mocked(trackAIChatServer).mockResolvedValue(undefined)
  vi.mocked(getFlag).mockReturnValue(false)
  vi.mocked(buildRAGContext).mockResolvedValue("")
  vi.mocked(validateWithRegexRetry).mockImplementation(async (context) => ({
    response: context.response,
    violations: [],
    retries: 0,
  }))
  vi.mocked(validateSemanticRules).mockResolvedValue({
    violated: false,
    rule: null,
    evidence: null,
    suggestion: null,
  })

  return {
    generateAIResponse,
    trackAIChatServer,
    buildRAGContext,
    enforceChatRateLimit,
  }
}

describe("/api/chat route", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it("shares response identity across model usage, telemetry, registration and delivered text", async () => {
    const { generateAIResponse, trackAIChatServer } = await setupMocks()
    const { registerResponseGeneration } = await import("@/lib/ai-response-feedback/generations")
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        role: "partner",
        message: "Help me inspect this",
        sessionId: "owned-session",
        scenarioId: "boundary",
      })
    )
    const body = (
      response as unknown as { data: { generationId: string; feedbackAvailable: boolean } }
    ).data
    expect(body.generationId).toMatch(/^[a-f0-9-]{36}$/)
    expect(body.feedbackAvailable).toBe(true)
    expect(generateAIResponse).toHaveBeenCalledWith(
      expect.any(String),
      expect.any(String),
      expect.any(Array),
      expect.objectContaining({
        generationId: body.generationId,
        sessionId: "owned-session",
        scenarioId: "boundary",
      })
    )
    expect(trackAIChatServer).toHaveBeenCalledWith(
      expect.objectContaining({ generationId: body.generationId, userId: "user-1" })
    )
    expect(registerResponseGeneration).toHaveBeenCalledWith(
      expect.objectContaining({
        generationId: body.generationId,
        userId: "user-1",
        kind: "partner",
        outputs: [{ id: body.generationId, content: "Mocked assistant reply" }],
      })
    )
  })

  it("keeps a generated reply usable when rating metadata cannot be registered", async () => {
    await setupMocks()
    const { registerResponseGeneration } = await import("@/lib/ai-response-feedback/generations")
    vi.mocked(registerResponseGeneration).mockResolvedValueOnce(false)
    const { POST } = await import("./route")
    const response = await POST(createRequest({ role: "partner", message: "Check my reasoning" }))
    expect((response as unknown as { data: unknown }).data).toMatchObject({
      reply: "Mocked assistant reply",
      generationId: expect.any(String),
      feedbackAvailable: false,
    })
  })

  // Freeze the model-facing contract before extracting the route's orchestration.
  // Hashes catch even subtle prompt/history changes without storing full prompts.
  it.each(
    ["dsa", "bugfix", "system-design"].flatMap((scenarioType) =>
      ["interviewer", "partner"].flatMap((role) =>
        [false, true].map((withSession) => ({ scenarioType, role, withSession }))
      )
    )
  )(
    "preserves model input for $scenarioType/$role/session=$withSession",
    async ({ scenarioType, role, withSession }) => {
      const { generateAIResponse, buildRAGContext } = await setupMocks()
      vi.mocked(buildRAGContext).mockResolvedValue("Retrieved pattern knowledge")
      const { POST } = await import("./route")
      const sessionContext = withSession
        ? buildSessionContext({
            task: {
              id: "contract",
              title: "Contract task",
              type: scenarioType,
              description: "Public task contract",
            },
            workspace: [
              {
                path: "src/main.js",
                role: "editable",
                content: "after",
                originalContent: "before",
              },
            ],
            code: "after",
            interviewerMessages: [
              { type: "user", message: "I will inspect the boundary", timestamp: 1 },
            ],
            partnerMessages: [{ type: "ai", message: "Read the visible tests", timestamp: 2 }],
          })
        : undefined
      const response = await POST(
        createRequest({
          role,
          scenarioType,
          sessionContext,
          message: "I will check a smaller example",
          scenarioTitle: "Contract task",
          scenarioPattern: "arrays-hashing",
          currentCode: "after",
          starterCodeLength: 6,
          elapsedTime: 300,
          context: [{ type: "user", message: "I will inspect the boundary" }],
          conversationTracker: { ...createEmptyTracker(), approachExplained: true, hintsGiven: 1 },
          testResults: [{ passed: false, description: "boundary case" }],
          solutionComplexity: { estimated: "O(n)", optimal: "O(n)", isOptimal: true },
          edgeCases: [{ description: "empty", input: [] }],
          userContext: { skill_level: "beginner" },
        })
      )
      expect(response.status).toBe(200)
      expect(generateAIResponse).toHaveBeenCalledOnce()
      const [system, turn, history, options] = vi.mocked(generateAIResponse).mock.calls[0]
      const hash = (value: unknown) =>
        createHash("sha256").update(JSON.stringify(value)).digest("hex")
      const { generationId, ...modelOptions } = options!
      expect(generationId).toEqual(expect.any(String))
      expect({
        system: hash(system),
        turn: hash(turn),
        history: hash(history),
        options: { ...modelOptions, abortSignal: undefined },
      }).toMatchSnapshot()
    }
  )

  it.each(["bugfix", "system-design"])(
    "does not import DSA retrieval or level checklists into %s",
    async (scenarioType) => {
      const { generateAIResponse, buildRAGContext } = await setupMocks()
      const { POST } = await import("./route")
      await POST(
        createRequest({
          role: "interviewer",
          message: "No questions; I'll investigate",
          scenarioType,
          scenarioPattern: "arrays-hashing",
          userContext: { skill_level: "beginner" },
          conversationTracker: { ...createEmptyTracker(), hintsGiven: 3 },
        })
      )
      expect(buildRAGContext).not.toHaveBeenCalled()
      const [system] = vi.mocked(generateAIResponse).mock.calls[0]
      expect(system).toContain("CANDIDATE EXPERIENCE: beginner")
      expect(system).not.toContain("### Appropriate Follow-up Questions")
      expect(system).not.toContain("### What to Look For (Must Have)")
      expect(system).not.toContain("PROBLEM PATTERN:")
      expect(system).not.toContain("Current hint level:")
      expect(system).not.toContain("hash map to store values")
    }
  )

  it.each([false, true])(
    "keeps baseline debugging runs in investigation with phase service=%s",
    async (useService) => {
      const { generateAIResponse } = await setupMocks()
      const { getFlag } = await import("@/lib/feature-flags")
      vi.mocked(getFlag).mockImplementation((flag) => flag === "USE_PHASE_SERVICE" && useService)
      const { POST } = await import("./route")
      const sessionContext = buildSessionContext({
        task: {
          id: "matcher",
          title: "Adjustment matcher",
          type: "bugfix",
          description: "Only open rows may match.",
        },
        workspace: [
          {
            path: "matcher.js",
            role: "editable",
            content: "original",
            originalContent: "original",
          },
        ],
        code: "original",
        interviewerMessages: [],
        partnerMessages: [],
      })
      sessionContext.testRunRevision = sessionContext.currentRevision
      sessionContext.testsMatchCurrentRevision = true
      await POST(
        createRequest({
          role: "interviewer",
          message: "Two tests fail",
          scenarioType: "bugfix",
          sessionContext,
          testResults: [{ passed: false }, { passed: false }],
          edgeCases: [{ description: "empty", input: [] }],
        })
      )
      const [system, turn] = vi.mocked(generateAIResponse).mock.calls[0]
      expect(turn).toContain("DEBUGGING PHASE: discussion")
      expect(system + turn).not.toContain("You MUST ask about at least ONE before they run tests")
      expect(system + turn).not.toContain("Missing before coding")
    }
  )

  it("does not inject DSA tool prerequisites into system design", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    await POST(
      createRequest({
        role: "interviewer",
        message: "I would separate reads and writes",
        scenarioType: "system-design",
        context: Array.from({ length: 6 }, () => ({ type: "user", message: "Thinking" })),
        conversationTracker: createEmptyTracker(),
        edgeCases: [{ description: "empty", input: [] }],
      })
    )
    const [system] = vi.mocked(generateAIResponse).mock.calls[0]
    expect(system).toContain("candidate-led design discussion")
    expect(system).not.toContain("DO NOT say 'code it up' yet")
    expect(system).not.toContain("You MUST ask about at least ONE before they run tests")
  })

  it("passes the original task, every file, and both attributed panels to the model", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const sessionContext = buildSessionContext({
      task: {
        id: "debug",
        title: "Rollup",
        type: "bugfix",
        description: "Read task.md and reproduce.",
      },
      workspace: [
        {
          path: "task.md",
          content: "Full public task",
          originalContent: "Full public task",
          role: "docs",
        },
        { path: "rollup.py", content: "after", originalContent: "before", role: "editable" },
      ],
      code: "after",
      interviewerMessages: [{ type: "user", message: "My hypothesis", timestamp: 20 }],
      partnerMessages: [
        { type: "ai", message: "Sparra suggested inspecting the boundary", timestamp: 10 },
      ],
    })
    const response = await POST(
      createRequest({
        message: "What should I verify?",
        role: "interviewer",
        scenarioType: "bugfix",
        scenarioTitle: "Rollup",
        sessionContext,
      })
    )
    expect(response.status).toBe(200)
    const [system, current, history] = vi.mocked(generateAIResponse).mock.calls[0]
    expect(system).toContain("Read task.md and reproduce.")
    expect(system).toContain('"originalContent":"before"')
    expect(current).toContain('"content":"after"')
    expect(current).toContain('"testsMatchCurrentRevision":false')
    expect(history?.[0].content).toContain("ai_partner; to=partner")
    expect(history?.[1].content).toContain("My hypothesis")
  })

  it.each(["interviewer", "partner"] as const)(
    "gives the %s the scenario trade-off focus and verification evidence without answers",
    async (role) => {
      const { generateAIResponse, buildRAGContext } = await setupMocks()
      const { POST } = await import("./route")
      const response = await POST(
        createRequest({
          role,
          message: "My fix passes. How should I compare the approaches?",
          scenarioId: "bugfix-comment-thread-merge",
          scenarioTitle: "Editor Comments: Sidebar Over-Counts Unresolved Threads",
          scenarioType: "bugfix",
          currentCode: "def merge_threads(existing_threads, incoming_threads): pass",
          testResults: [{ description: "merge keeps order", passed: true }],
        })
      )
      expect(response.status).toBe(200)
      const [systemPrompt, userPrompt] = vi.mocked(generateAIResponse).mock.calls[0]
      expect(systemPrompt).toContain("DEBUGGING FIX TRADE-OFF FOCUS")
      expect(systemPrompt).toContain("10,000 existing threads")
      expect(systemPrompt).toContain("merge keeps order - PASSED")
      expect(systemPrompt).not.toContain("index_by_id")
      expect(systemPrompt).not.toContain("existing_index >= 0")
      expect(userPrompt).toContain("def merge_threads")
      expect(buildRAGContext).not.toHaveBeenCalled()
    }
  )

  it("returns 400 for invalid request bodies", async () => {
    const { enforceChatRateLimit } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(createRequest({ role: "narrator", message: "hello" }))

    expect(response.status).toBe(400)
    expect(response.data).toEqual(
      expect.objectContaining({
        error: "Invalid request body",
      })
    )
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("rejects unauthenticated requests before reading the body or doing chat work", async () => {
    const { generateAIResponse, buildRAGContext } = await setupMocks()
    const { enforceQuota } = await import("@/lib/quota-enforcement")
    vi.mocked(enforceQuota).mockResolvedValueOnce({
      allowed: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })
    const request = createRequest({ role: "interviewer", message: "Hello" })
    request.json = vi.fn(request.json)
    const { POST } = await import("./route")
    expect((await POST(request)).status).toBe(401)
    expect(request.json).not.toHaveBeenCalled()
    expect(buildRAGContext).not.toHaveBeenCalled()
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("rejects oversized session payloads before model calls", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const response = await POST(createRequest({ message: "Hello", extra: "x".repeat(1_000_001) }))
    expect(response.status).toBe(413)
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("does not start background extraction after the request is aborted", async () => {
    await setupMocks()
    const { shouldRunExtraction, extractConversationState } =
      await import("@/lib/interview/conversation-extraction")
    vi.mocked(shouldRunExtraction).mockReturnValue(true)
    const request = createRequest({
      role: "interviewer",
      message: "My approach",
      context: [{ type: "user", message: "Thinking" }],
      conversationTracker: createEmptyTracker(),
    })
    const controller = new AbortController()
    controller.abort()
    Object.defineProperty(request, "signal", { value: controller.signal })
    const { POST } = await import("./route")
    expect((await POST(request)).status).toBe(200)
    expect(extractConversationState).not.toHaveBeenCalled()
  })

  it("returns the validated retry while preserving identity, cancellation, and cache bypass", async () => {
    const { generateAIResponse } = await setupMocks()
    const { validateWithRegexRetry } = await import("@/lib/interview/response-validation")
    vi.mocked(generateAIResponse).mockResolvedValueOnce({
      text: "Rejected reply",
      provider: "gemini-lite",
      latencyMs: 12,
    })
    vi.mocked(generateAIResponse).mockResolvedValueOnce({
      text: "Corrected reply",
      provider: "gemini-lite",
      latencyMs: 8,
    })
    vi.mocked(validateWithRegexRetry).mockImplementationOnce(
      async (_context, regenerate, retries) => {
        expect(retries).toBe(2)
        return {
          response: await regenerate("Do not reveal the solution"),
          retries: 1,
          violations: [],
        }
      }
    )
    const request = createRequest({
      role: "interviewer",
      message: "I am reading",
      userId: "spoofed",
      sessionId: "session-1",
    })
    const { POST } = await import("./route")
    const response = await POST(request)
    expect(response.data.reply).toBe("Corrected reply")
    expect(generateAIResponse).toHaveBeenCalledTimes(2)
    expect(vi.mocked(generateAIResponse).mock.calls[1][0]).toContain("Do not reveal the solution")
    expect(vi.mocked(generateAIResponse).mock.calls[1][3]).toMatchObject({
      userId: "user-1",
      sessionId: "session-1",
      skipCache: true,
      abortSignal: request.signal,
    })
  })

  it("does not apply interviewer validation to the partner lane", async () => {
    await setupMocks()
    const { validateWithRegexRetry, validateSemanticRules } =
      await import("@/lib/interview/response-validation")
    const { POST } = await import("./route")
    await POST(createRequest({ role: "partner", message: "Explain this" }))
    expect(validateWithRegexRetry).not.toHaveBeenCalled()
    expect(validateSemanticRules).not.toHaveBeenCalled()
  })

  it("does not await the log-only semantic observer", async () => {
    await setupMocks()
    const { validateSemanticRules } = await import("@/lib/interview/response-validation")
    let release: () => void = () => {}
    vi.mocked(validateSemanticRules).mockReturnValueOnce(
      new Promise((resolve) => {
        release = () => resolve({ violated: false, rule: null, evidence: null, suggestion: null })
      })
    )
    const { POST } = await import("./route")
    try {
      const response = await POST(createRequest({ role: "interviewer", message: "I am reading" }))
      expect(response.status).toBe(200)
      expect(validateSemanticRules).toHaveBeenCalledOnce()
    } finally {
      release()
    }
  })

  it("returns 400 when the context array exceeds the maximum length", async () => {
    const { generateAIResponse, enforceChatRateLimit } = await setupMocks()
    const { POST } = await import("./route")

    const oversizedContext = Array.from({ length: 2001 }, (_, index) => ({
      type: "user",
      message: `message ${index}`,
    }))

    const response = await POST(
      createRequest({
        role: "partner",
        message: "hello",
        context: oversizedContext,
      })
    )

    expect(response.status).toBe(400)
    expect(response.data).toEqual(
      expect.objectContaining({
        error: "Invalid request body",
      })
    )
    expect(generateAIResponse).not.toHaveBeenCalled()
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("does not call the model for an unowned or missing proactive session", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({ role: "interviewer", isProactive: true, timeSinceLastMessage: 600 })
    )
    expect(response.data).toMatchObject({ skipped: true, reply: null })
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("blocks an unanswered-question check-in before budget, retrieval, or generation", async () => {
    const { generateAIResponse, buildRAGContext } = await setupMocks()
    const { claimProactiveNudge } = await import("@/lib/interview/session-lifecycle/server")
    const { POST } = await import("./route")
    const sessionContext = buildSessionContext({
      task: {
        id: "matcher",
        title: "Adjustment matcher",
        type: "bugfix",
        description: "Public task",
      },
      workspace: [],
      code: "starter",
      interviewerMessages: [
        { type: "user", message: "Two failures", timestamp: 1 },
        { type: "ai", message: "What evidence supports your hypothesis?", timestamp: 2 },
      ],
      partnerMessages: [{ type: "user", message: "Help me inspect this", timestamp: 3 }],
    })
    const response = await POST(
      createRequest({
        role: "interviewer",
        isProactive: true,
        timeSinceLastMessage: 500,
        sessionId: "session-1",
        scenarioType: "bugfix",
        sessionContext,
        // The attributed timeline takes precedence over an incomplete legacy lane.
        context: [{ type: "user", message: "Two failures" }],
      })
    )
    expect(response.data).toMatchObject({
      skipped: true,
      reply: null,
      reason: expect.stringContaining("Waiting"),
    })
    expect(claimProactiveNudge).not.toHaveBeenCalled()
    expect(buildRAGContext).not.toHaveBeenCalled()
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("still answers a direct candidate question when a prior probe is open", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        role: "interviewer",
        scenarioType: "bugfix",
        message: "Can amountCents be missing?",
        context: [{ type: "ai", message: "What did you observe?" }],
      })
    )
    expect(response.status).toBe(200)
    expect(generateAIResponse).toHaveBeenCalledOnce()
    expect(vi.mocked(generateAIResponse).mock.calls[0][1]).toContain("Can amountCents be missing?")
  })

  it("requires a message unless the request is proactive", async () => {
    const { generateAIResponse, enforceChatRateLimit } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(createRequest({ role: "partner" }))

    expect(response.status).toBe(400)
    expect(response.data).toEqual({ error: "Message is required" })
    expect(generateAIResponse).not.toHaveBeenCalled()
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("skips proactive interviewer checks when there is little code and little silence", async () => {
    const { generateAIResponse, enforceChatRateLimit } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "interviewer",
        isProactive: true,
        sessionId: "session-1",
        currentCode: "let i = 0",
        timeSinceLastMessage: 30,
      })
    )

    expect(response.status).toBe(200)
    expect(response.data).toEqual({
      reply: null,
      skipped: true,
      reason: "Candidate is not silent long enough for a check-in",
    })
    expect(generateAIResponse).not.toHaveBeenCalled()
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("continues proactive interviewer checks after enough silence", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "interviewer",
        isProactive: true,
        currentCode: "let i = 0",
        timeSinceLastMessage: 120,
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    expect(response.status).toBe(200)
    expect(response.data).toEqual(
      expect.objectContaining({
        reply: "Mocked assistant reply",
        provider: "gemini-lite",
      })
    )
    expect(generateAIResponse).toHaveBeenCalledTimes(1)
    expect(vi.mocked(generateAIResponse).mock.calls[0][1]).toContain("[NATURAL CHECK-IN]")
  })

  it("does not use substantial starter code as permission to interrupt", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "interviewer",
        isProactive: true,
        currentCode:
          "function twoSum(nums, target) { const seen = new Map(); for (let i = 0; i < nums.length; i++) { const need = target - nums[i]; } }",
        timeSinceLastMessage: 10,
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    expect(response.status).toBe(200)
    expect(response.data).toMatchObject({ skipped: true, reply: null })
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("stays silent after the interviewer already ended the session", async () => {
    const { generateAIResponse, enforceChatRateLimit } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "interviewer",
        message: "one more thing",
        context: [{ type: "assistant", message: "Good luck with your interview. Take care." }],
      })
    )

    expect(response.status).toBe(200)
    expect(response.data).toEqual({
      reply: null,
      conversationEnded: true,
      endMessage:
        "The interview session has ended. Click 'See Full Interview Score' to see your score breakdown and detailed analysis.",
    })
    expect(generateAIResponse).not.toHaveBeenCalled()
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("returns the provider response and debug phase metadata for a normal partner message", async () => {
    const { generateAIResponse, trackAIChatServer, buildRAGContext, enforceChatRateLimit } =
      await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "partner",
        message: "Can you explain my bug?",
        context: [{ type: "user", message: "I am stuck" }],
        currentCode: "function twoSum(nums, target) { return [] }",
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        scenarioPattern: "arrays-hashing",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    expect(response.status).toBe(200)
    expect(response.data).toEqual(
      expect.objectContaining({
        reply: "Mocked assistant reply",
        provider: "gemini-lite",
        latencyMs: 12,
        _debug: expect.objectContaining({
          phase: expect.any(String),
          messageCount: 1,
        }),
      })
    )
    expect(generateAIResponse).toHaveBeenCalledTimes(1)
    expect(buildRAGContext).toHaveBeenCalledWith(
      expect.objectContaining({
        scenarioTitle: "Two Sum",
        userMessage: "Can you explain my bug?",
      })
    )
    expect(trackAIChatServer).toHaveBeenCalledWith(
      expect.objectContaining({
        sessionId: "session-1",
        userId: "user-1",
        interactionType: "partner",
        provider: "gemini-lite",
        // Provider-reported usage must reach the ai_chat event unchanged.
        tokensIn: 30,
        tokensOut: 12,
      })
    )
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("reveals an interviewer reply as a stream only after the final response is ready", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "interviewer",
        responseMode: "validated-stream",
        message: "Can input be empty?",
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        sessionId: "session-1",
      })
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("content-type")).toContain("application/x-ndjson")
    expect(generateAIResponse).toHaveBeenCalledTimes(1)

    const events = (await response.text())
      .trim()
      .split("\n")
      .map(
        (line) => JSON.parse(line) as { type: string; text?: string; response?: { reply: string } }
      )

    expect(events.map((event) => event.type)).toEqual(["delta", "done"])
    expect(events[0]?.text).toBe("Mocked assistant reply")
    expect(events[1]?.response?.reply).toBe("Mocked assistant reply")
  })

  it("charges the request policy once when AI generation fails", async () => {
    const { generateAIResponse, enforceChatRateLimit } = await setupMocks()
    const { POST } = await import("./route")

    vi.mocked(generateAIResponse).mockRejectedValueOnce(new Error("AI down"))

    const response = await POST(
      createRequest({
        role: "partner",
        message: "Can you explain my bug?",
        currentCode: "function twoSum(nums, target) { return [] }",
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    expect(response.status).toBe(500)
    expect(response.data).toEqual({ error: "Failed to process chat message. Please try again." })
    expect(enforceChatRateLimit).toHaveBeenCalledTimes(1)
    expect(enforceChatRateLimit).toHaveBeenCalledWith("user-1", "free")
  })

  it("returns 429 with the limiter's code when the per-minute AI cap refuses the turn", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const { AiRateLimitError } = await import("@/lib/rate-limiter")

    vi.mocked(generateAIResponse).mockRejectedValueOnce(
      new AiRateLimitError({
        allowed: false,
        reason: "rate_limit",
        code: "TOKEN_RATE_LIMIT_EXCEEDED",
        retryAfterSeconds: 12,
        message: "Token limit exceeded. 240,000 tokens/minute for free tier.",
        tier: "free",
      })
    )

    const response = await POST(
      createRequest({
        role: "partner",
        message: "Can you explain my bug?",
        currentCode: "function twoSum(nums, target) { return [] }",
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    // Not the generic 500: the client needs the code to offer Pro instead of "try again".
    expect(response.status).toBe(429)
    expect(response.data).toMatchObject({
      code: "TOKEN_RATE_LIMIT_EXCEEDED",
      tier: "free",
      retryAfter: 12,
    })
    expect(response.headers.get("Retry-After")).toBe("12")
  })

  it("applies the caller's plan to the per-minute AI cap", async () => {
    const { generateAIResponse } = await setupMocks()
    const { enforceQuota } = await import("@/lib/quota-enforcement")
    vi.mocked(enforceQuota).mockResolvedValue({ allowed: true, tier: "pro", userId: "user-1" })
    const { POST } = await import("./route")

    await POST(
      createRequest({
        role: "partner",
        message: "Can you explain my bug?",
        currentCode: "function twoSum(nums, target) { return [] }",
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    // Every call used to default to "free", so Pro accounts got the free cap.
    expect(vi.mocked(generateAIResponse).mock.calls.length).toBeGreaterThan(0)
    for (const call of vi.mocked(generateAIResponse).mock.calls) {
      expect(call[3]).toMatchObject({ userTier: "pro" })
    }
  })

  it("returns the chat response without waiting on background conversation extraction", async () => {
    await setupMocks()
    const { shouldRunExtraction, extractConversationState } =
      await import("@/lib/interview/conversation-extraction")

    // Force the deferred extraction to actually run for this request...
    vi.mocked(shouldRunExtraction).mockReturnValue(true)

    // ...but make the extraction LLM call hang forever. If the route ever awaits
    // extraction in the request-critical path again, this never-resolving promise
    // would block POST and time the test out — exactly the regression we want to
    // catch. The response must come back while extraction is still pending.
    let releaseExtraction: () => void = () => {}
    const hangingExtraction = new Promise<Record<string, never>>((resolve) => {
      releaseExtraction = () => resolve({})
    })
    vi.mocked(extractConversationState).mockReturnValue(
      hangingExtraction as ReturnType<typeof extractConversationState>
    )

    const { createEmptyTracker } = await import("@/lib/interview/phases/tracker")
    const { POST } = await import("./route")

    const response = await POST(
      createRequest({
        role: "interviewer",
        message: "Here is my approach to the problem.",
        context: [{ type: "user", message: "I am thinking about a hash map." }],
        conversationTracker: createEmptyTracker(),
        currentCode: "function twoSum(nums, target) { return [] }",
        scenarioTitle: "Two Sum",
        scenarioType: "dsa",
        scenarioPattern: "arrays-hashing",
        sessionId: "session-1",
        userId: "user-1",
      })
    )

    // The response is returned even though extraction is still pending.
    expect(response.status).toBe(200)
    // Extraction was triggered in the background (deferred after the response),
    // proving it ran but did not block the request-critical path.
    expect(extractConversationState).toHaveBeenCalledTimes(1)

    // Let the background promise settle so it does not leak across tests.
    releaseExtraction()
  })
})

describe("interviewer native Sparra handoff", () => {
  beforeEach(() => vi.clearAllMocks())
  it.each(["json", "validated-stream"] as const)(
    "returns the action in %s without another provider call",
    async (responseMode) => {
      const { generateAIResponse } = await setupMocks()
      vi.mocked(generateAIResponse).mockResolvedValueOnce({
        text: "",
        provider: "openai-none",
        latencyMs: 12,
        toolCalls: [{ name: "open_sparra", args: {} }],
      })
      const { POST } = await import("./route")
      const response = await POST(
        createRequest({
          message: "Can you walk me through monitor_eval.py with a sample input?",
          role: "interviewer",
          scenarioType: "bugfix",
          partnerAvailable: true,
          responseMode,
        })
      )
      expect(response.status).toBe(200)
      const body =
        responseMode === "validated-stream"
          ? await (
              await import("@/lib/interview/chat/validated-response-stream")
            ).readValidatedChatStream(response, () => {})
          : (response as unknown as { data: Record<string, unknown> }).data
      expect(body.action).toEqual({ type: "open_sparra" })
      expect(body.reply).toContain("Try Sparra, your AI partner")
      expect(generateAIResponse).toHaveBeenCalledOnce()
      expect(vi.mocked(generateAIResponse).mock.calls[0][3]?.tools?.[0].function.name).toBe(
        "open_sparra"
      )
    }
  )
  it("keeps requirement clarification with the interviewer", async () => {
    const { generateAIResponse } = await setupMocks()
    vi.mocked(generateAIResponse).mockResolvedValueOnce({
      text: "Use the fixed evaluation window from the task.",
      provider: "openai-none",
      latencyMs: 12,
    })
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        message: "Is the time window fixed?",
        role: "interviewer",
        scenarioType: "bugfix",
        partnerAvailable: true,
      })
    )
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
    expect(generateAIResponse).toHaveBeenCalledOnce()
  })
  it.each([
    { partnerAvailable: false },
    { scenarioType: "dsa" },
    { role: "partner" },
    { isPostInterview: true },
    { hasSubmitted: true },
  ])("does not execute unexpected tool calls in an unavailable session: %j", async (overrides) => {
    const { generateAIResponse } = await setupMocks()
    vi.mocked(generateAIResponse).mockResolvedValueOnce({
      text: "Let's continue here.",
      provider: "openai-none",
      latencyMs: 12,
      toolCalls: [{ name: "open_sparra", args: {} }],
    })
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        message: "Explain this function",
        role: "interviewer",
        scenarioType: "bugfix",
        partnerAvailable: true,
        ...overrides,
      })
    )
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
    expect(vi.mocked(generateAIResponse).mock.calls[0][3]?.tools).toBeUndefined()
  })
  it("never interprets an action-looking sentence as a native tool call", async () => {
    const { generateAIResponse } = await setupMocks()
    vi.mocked(generateAIResponse).mockResolvedValueOnce({
      text: 'open_sparra {"type":"open_sparra"}',
      provider: "openai-none",
      latencyMs: 12,
    })
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        message: "Explain this function",
        role: "interviewer",
        scenarioType: "bugfix",
        partnerAvailable: true,
      })
    )
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
  })
})

describe("deterministic interviewer completion", () => {
  beforeEach(() => vi.clearAllMocks())

  it.each(["json", "validated-stream"] as const)(
    "delivers completion after an explicit request to close in %s",
    async (responseMode) => {
      const { generateAIResponse, buildRAGContext } = await setupMocks()
      const { POST } = await import("./route")
      const response = await POST(
        createRequest({
          role: "interviewer",
          isPostInterview: true,
          hasSubmitted: true,
          message: "How do I close this interview?",
          context: [
            { type: "ai", message: "Any questions for me about the problem or anything else?" },
          ],
          responseMode,
        })
      )
      const body =
        responseMode === "validated-stream"
          ? await (
              await import("@/lib/interview/chat/validated-response-stream")
            ).readValidatedChatStream(response, () => {})
          : (response as unknown as { data: Record<string, unknown> }).data

      expect(body).toMatchObject({
        action: { type: "end_interview" },
        reply: INTERVIEW_COMPLETION_REPLY,
        provider: "local",
        feedbackAvailable: false,
      })
      expect(generateAIResponse).not.toHaveBeenCalled()
      expect(buildRAGContext).not.toHaveBeenCalled()
      const { registerResponseGeneration } = await import("@/lib/ai-response-feedback/generations")
      expect(registerResponseGeneration).not.toHaveBeenCalled()
    }
  )

  it("allows asking for the score after a previous goodbye instead of returning button instructions", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        role: "interviewer",
        isPostInterview: true,
        hasSubmitted: true,
        message: "where can I fin the full interview score ?",
        context: [{ type: "ai", message: "Best of luck with your interview." }],
      })
    )
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toEqual({
      type: "end_interview",
    })
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("preserves authorization before a local completion response", async () => {
    const { generateAIResponse } = await setupMocks()
    const { enforceQuota } = await import("@/lib/quota-enforcement")
    vi.mocked(enforceQuota).mockResolvedValueOnce({
      allowed: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    })
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        role: "interviewer",
        isPostInterview: true,
        hasSubmitted: true,
        message: "End the interview",
      })
    )
    expect(response.status).toBe(401)
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("does not deliver a completion action for an aborted request", async () => {
    const { generateAIResponse } = await setupMocks()
    const request = createRequest({
      role: "interviewer",
      isPostInterview: true,
      hasSubmitted: true,
      message: "End the interview",
    })
    const controller = new AbortController()
    controller.abort()
    Object.defineProperty(request, "signal", { value: controller.signal })
    const { POST } = await import("./route")
    const response = await POST(request)
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("continues technical discussion without a completion call", async () => {
    const { generateAIResponse } = await setupMocks()
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({
        role: "interviewer",
        isPostInterview: true,
        hasSubmitted: true,
        message: "My solution is O(N) time and space; O(1) space brute force takes O(N^2).",
      })
    )
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
    expect(generateAIResponse).toHaveBeenCalledOnce()
  })

  it.each(["json", "validated-stream"] as const)(
    "rejects an unsolicited model completion after the reported boundary answer in %s",
    async (responseMode) => {
      const { generateAIResponse } = await setupMocks()
      vi.mocked(generateAIResponse).mockResolvedValueOnce({
        text: "Noted. Any questions about the problem?",
        provider: "openai-none",
        latencyMs: 12,
        toolCalls: [{ name: "end_interview", args: {} }],
      })
      const { POST } = await import("./route")
      const response = await POST(
        createRequest({
          role: "interviewer",
          scenarioType: "bugfix",
          isPostInterview: true,
          hasSubmitted: true,
          candidateMessage: "two events same user 1801 seconds apart -> count 2",
          message: "two events same user 1801 seconds apart -> count 2",
          context: [
            {
              type: "ai",
              message:
                "What case would you add for a gap just over 1800 seconds, and what session count should it produce?",
            },
          ],
          responseMode,
        })
      )
      const body =
        responseMode === "validated-stream"
          ? await (
              await import("@/lib/interview/chat/validated-response-stream")
            ).readValidatedChatStream(response, () => {})
          : (response as unknown as { data: Record<string, unknown> }).data
      expect(body.action).toBeUndefined()
      expect(body.reply).toBe("Noted. Any questions about the problem?")
      expect(vi.mocked(generateAIResponse).mock.calls[0][3]?.tools).toBeUndefined()
      expect(generateAIResponse).toHaveBeenCalledOnce()
    }
  )

  it("ignores a completion tool call before submission", async () => {
    const { generateAIResponse } = await setupMocks()
    vi.mocked(generateAIResponse).mockResolvedValueOnce({
      text: "Let's finish working on the problem first.",
      provider: "openai-none",
      latencyMs: 12,
      toolCalls: [{ name: "end_interview", args: {} }],
    })
    const { POST } = await import("./route")
    const response = await POST(
      createRequest({ role: "interviewer", message: "I'm done with that loop" })
    )
    expect((response as unknown as { data: Record<string, unknown> }).data.action).toBeUndefined()
  })
})

describe("interviewer acknowledgments", () => {
  beforeEach(() => vi.clearAllMocks())
  it.each(["json", "validated-stream"] as const)(
    "returns a reaction in %s without generating or retrieving a reply",
    async (responseMode) => {
      const { generateAIResponse, buildRAGContext } = await setupMocks()
      const { POST } = await import("./route")
      const response = await POST(
        createRequest({
          message:
            "[CANDIDATE to=interviewer; id=turn; at=2026-10-26]\nsure, let me inspect the files\n\n[TIME: 3 min elapsed]",
          candidateMessage: "sure, let me inspect the files",
          role: "interviewer",
          responseMode,
          context: [{ type: "ai", message: "Take a moment to inspect the repo." }],
        })
      )
      expect(response.status).toBe(200)
      const body =
        responseMode === "validated-stream"
          ? await (
              await import("@/lib/interview/chat/validated-response-stream")
            ).readValidatedChatStream(response, () => {})
          : (response as unknown as { data: Record<string, unknown> }).data
      expect(body).toMatchObject({ reply: "", reaction: "acknowledged", provider: "local" })
      expect(generateAIResponse).not.toHaveBeenCalled()
      expect(buildRAGContext).not.toHaveBeenCalled()
    }
  )
})

it("lets Sable choose a native reaction for other wording in the existing model turn", async () => {
  vi.clearAllMocks()
  const { generateAIResponse } = await setupMocks()
  vi.mocked(generateAIResponse).mockResolvedValueOnce({
    text: "",
    provider: "openai-none",
    latencyMs: 12,
    toolCalls: [{ name: "acknowledge_message", args: {} }],
  })
  const { POST } = await import("./route")
  const response = await POST(
    createRequest({
      message: "Leave this with me while I investigate independently",
      role: "interviewer",
      context: [{ type: "ai", message: "Inspect the files before making the change." }],
    })
  )
  expect((response as unknown as { data: Record<string, unknown> }).data).toMatchObject({
    reply: "",
    reaction: "acknowledged",
  })
  expect(generateAIResponse).toHaveBeenCalledOnce()
})

describe("/api/chat guest trial turns", () => {
  const GUEST_ID = "guest-12345678-1234-1234-1234-123456789abc"

  function createGuestRequest(body: unknown, headers: Record<string, string> = {}) {
    const request = new NextRequest("http://localhost/api/chat", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Guest-Id": GUEST_ID,
        ...headers,
      },
    })
    request.json = async () => body
    return request
  }

  it("allows an authorized guest turn and attaches remaining-turn headers", async () => {
    vi.clearAllMocks()
    const { generateAIResponse } = await setupMocks()
    const { guestChatRateLimit } = await import("@/lib/rate-limiting")
    const { authorizeGuestChatTurn } = await import("@/lib/interview/chat/guest-chat-auth")
    const { enforceQuota } = await import("@/lib/quota-enforcement")

    vi.mocked(guestChatRateLimit).mockResolvedValueOnce(null)
    vi.mocked(authorizeGuestChatTurn).mockResolvedValueOnce({
      kind: "allowed",
      guestId: GUEST_ID,
      sessionId: "guest-sess-1",
      turnsUsed: 1,
      turnsRemaining: 2,
    })

    const { POST } = await import("./route")
    const response = await POST(
      createGuestRequest({
        message: "I think the cache key collides on tenant id",
        role: "interviewer",
        sessionId: "guest-sess-1",
        context: [],
      })
    )

    expect(response.status).toBe(200)
    expect(response.headers.get("X-Guest-Turns-Remaining")).toBe("2")
    expect(response.headers.get("X-Guest-Turns-Limit")).toBe("3")
    expect(enforceQuota).not.toHaveBeenCalled()
    expect(generateAIResponse).toHaveBeenCalledOnce()
  })

  it("returns 403 GUEST_CHAT_LIMIT_REACHED without calling the LLM once trial turns are used", async () => {
    vi.clearAllMocks()
    const { generateAIResponse } = await setupMocks()
    const { guestChatRateLimit } = await import("@/lib/rate-limiting")
    const { authorizeGuestChatTurn } = await import("@/lib/interview/chat/guest-chat-auth")

    vi.mocked(guestChatRateLimit).mockResolvedValueOnce(null)
    vi.mocked(authorizeGuestChatTurn).mockResolvedValueOnce({
      kind: "denied",
      status: 403,
      body: {
        error: "Free trial interviewer limit reached.",
        code: "GUEST_CHAT_LIMIT_REACHED",
        turnsUsed: 3,
        turnsLimit: 3,
      },
    })

    const { POST } = await import("./route")
    const response = await POST(
      createGuestRequest({
        message: "Fourth question",
        role: "interviewer",
        sessionId: "guest-sess-1",
        context: [],
      })
    )

    expect(response.status).toBe(403)
    expect((response as unknown as { data: Record<string, unknown> }).data).toMatchObject({
      code: "GUEST_CHAT_LIMIT_REACHED",
    })
    expect(generateAIResponse).not.toHaveBeenCalled()
  })

  it("refunds the guest turn when a local acknowledgment handles the message or the provider fails", async () => {
    vi.clearAllMocks()
    const { generateAIResponse } = await setupMocks()
    const { guestChatRateLimit } = await import("@/lib/rate-limiting")
    const { authorizeGuestChatTurn, refundGuestChatTurn } =
      await import("@/lib/interview/chat/guest-chat-auth")

    vi.mocked(guestChatRateLimit).mockResolvedValue(null)
    vi.mocked(authorizeGuestChatTurn).mockResolvedValue({
      kind: "allowed",
      guestId: GUEST_ID,
      sessionId: "guest-sess-1",
      turnsUsed: 1,
      turnsRemaining: 2,
    })

    const { POST } = await import("./route")

    // Local receipt ("sure, let me inspect the files") does not consume a guest turn
    const localRes = await POST(
      createGuestRequest({
        message:
          "[CANDIDATE to=interviewer; id=turn; at=2026-10-26]\nsure, let me inspect the files",
        candidateMessage: "sure, let me inspect the files",
        role: "interviewer",
        sessionId: "guest-sess-1",
        context: [{ type: "ai", message: "Take a moment to inspect the repo." }],
      })
    )
    expect(localRes.status).toBe(200)
    expect(localRes.headers.get("X-Guest-Turns-Remaining")).toBe("3")
    expect(refundGuestChatTurn).toHaveBeenCalledWith("guest-sess-1", GUEST_ID)

    // Provider error also refunds the reserved turn
    vi.mocked(refundGuestChatTurn).mockClear()
    vi.mocked(generateAIResponse).mockRejectedValueOnce(new Error("provider down"))
    const errRes = await POST(
      createGuestRequest({
        message: "What edge cases matter here?",
        role: "interviewer",
        sessionId: "guest-sess-1",
        context: [],
      })
    )
    expect(errRes.status).toBe(500)
    expect(refundGuestChatTurn).toHaveBeenCalledWith("guest-sess-1", GUEST_ID)
  })

  it("rejects malformed guest IDs and never downgrades an invalid Bearer token to guest mode", async () => {
    vi.clearAllMocks()
    await setupMocks()
    const { enforceQuota } = await import("@/lib/quota-enforcement")
    const { authorizeGuestChatTurn } = await import("@/lib/interview/chat/guest-chat-auth")

    const { POST } = await import("./route")

    const badGuest = await POST(
      createGuestRequest({ message: "hi", role: "interviewer" }, { "X-Guest-Id": "guest-invalid" })
    )
    expect(badGuest.status).toBe(401)
    expect(authorizeGuestChatTurn).not.toHaveBeenCalled()

    vi.mocked(enforceQuota).mockResolvedValueOnce({
      allowed: false,
      response: NextResponse.json(
        { error: "Invalid token" },
        { status: 401 }
      ) as unknown as Response,
    })
    const badBearer = await POST(
      createGuestRequest(
        { message: "hi", role: "interviewer", sessionId: "guest-sess-1" },
        { Authorization: "Bearer invalid-token", "X-Guest-Id": GUEST_ID }
      )
    )
    expect(badBearer.status).toBe(401)
    expect(enforceQuota).toHaveBeenCalledOnce()
    expect(authorizeGuestChatTurn).not.toHaveBeenCalled()
  })
})
