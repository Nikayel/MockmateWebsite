/**
 * Tests for quota-enforcement.ts
 * Ensures quota limits are properly enforced
 */

import { describe, it, expect, beforeEach, vi } from "vitest"

// Mock Firebase Admin
vi.mock("../firebase-admin", () => ({
  adminDb: {
    collection: vi.fn(() => ({
      doc: vi.fn(() => ({
        get: vi.fn(() =>
          Promise.resolve({ exists: true, data: () => ({ subscription_tier: "free" }) })
        ),
      })),
      where: vi.fn(() => ({
        get: vi.fn(() => Promise.resolve({ docs: [] })),
      })),
    })),
  },
  adminAuth: {
    verifyIdToken: vi.fn(() => Promise.resolve({ uid: "test-user-id" })),
  },
}))

// Mock logger
vi.mock("../logger", () => ({
  logger: {
    debug: vi.fn(),
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}))

// Mock config
vi.mock("../config", () => ({
  PRICING_CONFIG: {
    free: { sessionsPerMonth: 2 },
    pro: { sessionsPerMonth: 100 },
  },
}))

// Mock the global spend guard so the aggregate ceiling is OFF by default
// (individual tests override isGlobalCeilingExceeded to simulate a breach).
vi.mock("../global-spend-guard", () => ({
  isGlobalCeilingExceeded: vi.fn(() => Promise.resolve(false)),
}))

// Mock the daily-cost reader so the paid path can flow PAST the session gate to
// its allow without hitting real Firestore (the real reader throws on the
// mocked handles, which routes into fail-open and masks the gate under test).
vi.mock("../usage-tracking", () => ({
  getUserDailyCost: vi.fn(() => Promise.resolve(0)),
  resolveDailyBudgetCap: vi.fn(() => 14),
}))

// Helper: build a minimal NextRequest-like object with controllable headers.
function makeRequest(headers: Record<string, string> = {}) {
  return {
    headers: {
      get: vi.fn((name: string) => headers[name] ?? null),
    },
    clone: vi.fn(() => ({ json: vi.fn(() => Promise.resolve({})) })),
  } as any
}

const VALID_GUEST_ID = "guest-12345678-1234-1234-1234-123456789abc"

describe("Quota Enforcement", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("Session Limits", () => {
    it("should allow requests when under session limit", async () => {
      // Import after mocking
      const { checkQuota } = await import("../quota-enforcement")

      const mockRequest = {
        headers: {
          get: vi.fn((name: string) => {
            if (name === "Authorization") return "Bearer mock-token"
            return null
          }),
        },
        clone: vi.fn(() => ({
          json: vi.fn(() => Promise.resolve({ userId: "test-user" })),
        })),
      } as any

      const result = await checkQuota(mockRequest)
      expect(result.allowed).toBe(true)
    })

    it("should include user tier in result", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const mockRequest = {
        headers: {
          get: vi.fn((name: string) => null),
        },
        clone: vi.fn(() => ({
          json: vi.fn(() => Promise.resolve({ userId: "test-user" })),
        })),
      } as any

      const result = await checkQuota(mockRequest)
      // Anonymous users get free tier defaults
      expect(["free", "pro", "enterprise"]).toContain(result.tier)
    })
  })

  describe("Budget Limits", () => {
    it("should track budget usage", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const mockRequest = {
        headers: {
          get: vi.fn(() => null),
        },
        clone: vi.fn(() => ({
          json: vi.fn(() => Promise.resolve({})),
        })),
      } as any

      const result = await checkQuota(mockRequest)
      expect(result).toHaveProperty("budgetUsed")
      expect(result).toHaveProperty("budgetLimit")
    })
  })

  describe("Anonymous Users", () => {
    it("should allow anonymous users (handled by rate limiting)", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const mockRequest = {
        headers: {
          get: vi.fn(() => null),
        },
        clone: vi.fn(() => ({
          json: vi.fn(() => Promise.resolve({})),
        })),
      } as any

      const result = await checkQuota(mockRequest)
      expect(result.allowed).toBe(true)
      expect(result.userId).toBe("anonymous")
    })
  })

  describe("Global spend ceiling", () => {
    // The ceiling used to be checked only on the authenticated path, AFTER the
    // guest and anonymous branches had already returned `allowed: true`. So a
    // spend emergency stopped signed-in users while leaving exactly the callers
    // with no per-user budget running. These pin the gate that closed that.
    beforeEach(async () => {
      const guard = await import("../global-spend-guard")
      vi.mocked(guard.isGlobalCeilingExceeded).mockResolvedValue(true)
    })

    afterEach(async () => {
      const guard = await import("../global-spend-guard")
      vi.mocked(guard.isGlobalCeilingExceeded).mockResolvedValue(false)
    })

    it("blocks ANONYMOUS callers when the ceiling is reached", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest())

      expect(result.allowed).toBe(false)
      expect(result.code).toBe("GLOBAL_CAPACITY_LIMIT")
      expect(result.response?.status).toBe(503)
    })

    it("blocks GUEST callers when the ceiling is reached", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest({ "X-Guest-Id": VALID_GUEST_ID }))

      expect(result.allowed).toBe(false)
      expect(result.code).toBe("GLOBAL_CAPACITY_LIMIT")
    })

    it("still rejects an unauthenticated caller on a cost-bearing route with 401, not 503", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      // The requireAuth gate runs BEFORE the ceiling on purpose: an anonymous
      // caller should not learn the platform's operational state.
      const result = await checkQuota(makeRequest(), { requireAuth: true })

      expect(result.allowed).toBe(false)
      expect(result.response?.status).toBe(401)
    })
  })

  describe("Error Handling", () => {
    it("should fail open when quota check fails", async () => {
      // Mock a failure
      const { adminDb } = await import("../firebase-admin")
      vi.mocked(adminDb.collection).mockImplementationOnce(() => {
        throw new Error("Database error")
      })

      const { checkQuota } = await import("../quota-enforcement")

      const mockRequest = {
        headers: {
          get: vi.fn((name: string) => null),
        },
        clone: vi.fn(() => ({
          json: vi.fn(() => Promise.resolve({ userId: "test-user" })),
        })),
      } as any

      // Should not throw, should allow request
      const result = await checkQuota(mockRequest)
      expect(result.allowed).toBe(true)
    })
  })

  describe("Tier-based Limits", () => {
    it("should apply correct limits for free tier", async () => {
      const { PRICING_CONFIG } = await import("../config")
      expect(PRICING_CONFIG.free.sessionsPerMonth).toBe(2)
    })

    it("should apply correct limits for pro tier", async () => {
      const { PRICING_CONFIG } = await import("../config")
      expect(PRICING_CONFIG.pro.sessionsPerMonth).toBe(100)
    })
  })

  // 2026-08-18: the session-count gate on cost-bearing routes applies to the
  // FREE tier only. Paid quotas meter distinct questions at session start and
  // same-period redos are free, so a paid user legitimately chats at
  // limit/limit inside a redo session; blocking here killed that session's AI.
  describe("session limit gate (free-only)", () => {
    function mockQuotaState(tier: string, sessionsUsed: number) {
      const summaryDoc = {
        get: vi.fn(() => Promise.resolve({ exists: true, data: () => ({ totalCost: 0 }) })),
      }
      const profileDoc = {
        get: vi.fn(() =>
          Promise.resolve({ exists: true, data: () => ({ subscription_tier: tier }) })
        ),
        collection: vi.fn(() => ({ doc: vi.fn(() => summaryDoc) })),
      }
      const quotaDoc = {
        data: () => ({
          sessions_used: sessionsUsed,
          free_opens_remaining: 0,
          period_start: new Date().toISOString(),
        }),
      }
      return { profileDoc, quotaDoc }
    }

    async function installMocks(tier: string, sessionsUsed: number) {
      const { profileDoc, quotaDoc } = mockQuotaState(tier, sessionsUsed)
      const { adminDb } = await import("../firebase-admin")
      // The "fail open" test above queues a mockImplementationOnce(throw) that
      // its own ANONYMOUS request never consumes (it never touches Firestore),
      // and a pending once-impl outranks mockImplementation. Reset it so these
      // tests exercise the gate, not a stale injected outage.
      vi.mocked(adminDb.collection).mockReset()
      vi.mocked(adminDb.collection).mockImplementation(
        (name: string) =>
          (name === "profile_quota"
            ? {
                where: vi.fn(() => ({
                  orderBy: vi.fn(() => ({
                    limit: vi.fn(() => ({
                      get: vi.fn(() => Promise.resolve({ docs: [quotaDoc] })),
                    })),
                  })),
                })),
              }
            : { doc: vi.fn(() => profileDoc) }) as any
      )
    }

    it("allows a FREE user at their session limit to finish chatting inside their final started session", async () => {
      await installMocks("free", 2) // at the mocked free limit of 2 (final active session)

      const { checkQuota } = await import("../quota-enforcement")
      const result = await checkQuota(makeRequest({ Authorization: "Bearer valid-token" }), {
        requireAuth: true,
      })

      expect(result.allowed).toBe(true)
      expect(result.sessionsUsed).toBe(2)
    })

    it("blocks a FREE user strictly over their session limit with 429 QUOTA_EXCEEDED", async () => {
      await installMocks("free", 3) // strictly over mocked free limit of 2

      const { checkQuota } = await import("../quota-enforcement")
      const result = await checkQuota(makeRequest({ Authorization: "Bearer valid-token" }), {
        requireAuth: true,
      })

      expect(result.allowed).toBe(false)
      expect(result.code).toBe("QUOTA_EXCEEDED")
      expect(result.response?.status).toBe(429)
    })

    it("does NOT block a PRO user at their session limit (budget caps own paid spend)", async () => {
      await installMocks("pro", 100) // at the mocked pro limit

      const { checkQuota } = await import("../quota-enforcement")
      const result = await checkQuota(makeRequest({ Authorization: "Bearer valid-token" }), {
        requireAuth: true,
      })

      expect(result.allowed).toBe(true)
      expect(result.sessionsUsed).toBe(100)
    })
  })

  // Cost-bearing routes (chat/feedback/execute/analyze-complexity) pass
  // { requireAuth: true }. Signed-out callers MUST be rejected with 401 so they
  // cannot drive paid LLM / code-execution spend.
  describe("requireAuth gate (cost-bearing routes)", () => {
    it("rejects an anonymous request (no auth, no guest id) with 401 AUTH_REQUIRED", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest({}), { requireAuth: true })

      expect(result.allowed).toBe(false)
      expect(result.code).toBe("AUTH_REQUIRED")
      expect(result.response?.status).toBe(401)
    })

    it("rejects a guest-header-only request with 401 (guests must sign in for paid AI)", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest({ "X-Guest-Id": VALID_GUEST_ID }), {
        requireAuth: true,
      })

      // requireAuth short-circuits BEFORE the guest-quota path.
      expect(result.allowed).toBe(false)
      expect(result.code).toBe("AUTH_REQUIRED")
      expect(result.response?.status).toBe(401)
    })

    it("allows an authenticated request and returns the verified uid", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest({ Authorization: "Bearer valid-token" }), {
        requireAuth: true,
      })

      expect(result.allowed).toBe(true)
      expect(result.userId).toBe("test-user-id") // from mocked verifyIdToken
    })

    it("still allows anonymous when requireAuth is NOT set (back-compat)", async () => {
      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest({}))

      expect(result.allowed).toBe(true)
      expect(result.userId).toBe("anonymous")
    })
  })

  // Aggregate kill-switch: even within-budget authed users are paused once the
  // platform-wide daily spend ceiling is reached.
  describe("global daily spend ceiling", () => {
    it("blocks an authenticated request with 503 when the ceiling is reached", async () => {
      // Full adminDb mock so getUserQuota SUCCEEDS (under-limit, $0 used) and
      // execution reaches the global-ceiling check rather than fail-open.
      const summaryDoc = {
        get: vi.fn(() => Promise.resolve({ exists: true, data: () => ({ totalCost: 0 }) })),
      }
      const profileDoc = {
        get: vi.fn(() =>
          Promise.resolve({ exists: true, data: () => ({ subscription_tier: "free" }) })
        ),
        collection: vi.fn(() => ({ doc: vi.fn(() => summaryDoc) })),
      }
      const { adminDb } = await import("../firebase-admin")
      vi.mocked(adminDb.collection).mockImplementation(
        (name: string) =>
          (name === "profile_quota"
            ? {
                where: vi.fn(() => ({
                  orderBy: vi.fn(() => ({
                    limit: vi.fn(() => ({ get: vi.fn(() => Promise.resolve({ docs: [] })) })),
                  })),
                })),
              }
            : { doc: vi.fn(() => profileDoc) }) as any
      )

      const { isGlobalCeilingExceeded } = await import("../global-spend-guard")
      vi.mocked(isGlobalCeilingExceeded).mockResolvedValueOnce(true)

      const { checkQuota } = await import("../quota-enforcement")

      const result = await checkQuota(makeRequest({ Authorization: "Bearer valid-token" }), {
        requireAuth: true,
      })

      expect(result.allowed).toBe(false)
      expect(result.code).toBe("GLOBAL_CAPACITY_LIMIT")
      expect(result.response?.status).toBe(503)
    })
  })
})

describe("Budget Warning", () => {
  it("should warn at 75% budget usage", async () => {
    const { checkBudgetWarning } = await import("../quota-enforcement")

    // Mock a user at 75% budget
    vi.mocked((await import("../firebase-admin")).adminDb.collection).mockImplementation(
      () =>
        ({
          doc: vi.fn(() => ({
            get: vi.fn(() =>
              Promise.resolve({
                exists: true,
                data: () => ({
                  totalCost: 18.75, // 75% of $25
                }),
              })
            ),
          })),
          where: vi.fn(() => ({
            get: vi.fn(() =>
              Promise.resolve({
                docs: [
                  {
                    data: () => ({
                      sessions_used: 10,
                      sessions_limit: 35,
                      period_start: new Date().toISOString(),
                    }),
                  },
                ],
              })
            ),
          })),
        }) as any
    )

    // The function should handle missing user gracefully
    const result = await checkBudgetWarning("test-user")
    expect(result).toHaveProperty("warn")
    expect(result).toHaveProperty("percentUsed")
  })
})
