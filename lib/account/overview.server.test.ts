import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Profile } from "@/lib/types"

const mocks = vi.hoisted(() => ({
  profileGet: vi.fn(),
  learningStateGet: vi.fn(),
  getUserQuota: vi.fn(),
  syncSubscriptionFromStripe: vi.fn(),
  loggerError: vi.fn(),
  loggerWarn: vi.fn(),
}))

vi.mock("@/lib/firebase-admin", () => ({
  adminDb: {
    collection: vi.fn((name: string) => ({
      doc: vi.fn(() => ({
        get: name === "user_learning_state" ? mocks.learningStateGet : mocks.profileGet,
      })),
    })),
  },
}))

vi.mock("@/lib/quota-enforcement", () => ({
  getUserQuota: mocks.getUserQuota,
}))

vi.mock("@/lib/stripe-helpers", () => ({
  syncSubscriptionFromStripe: mocks.syncSubscriptionFromStripe,
}))

vi.mock("@/lib/logger", () => ({
  logger: { error: mocks.loggerError, warn: mocks.loggerWarn },
}))

function profile(overrides: Partial<Profile> = {}): Profile {
  return {
    id: "user-1",
    email: "developer@example.com",
    subscription_tier: "free",
    created_at: "2026-01-01T00:00:00.000Z",
    updated_at: "2026-01-01T00:00:00.000Z",
    ...overrides,
  }
}

describe("getAccountOverview", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.profileGet.mockResolvedValue({ exists: true, data: () => profile() })
    mocks.learningStateGet.mockResolvedValue({ exists: false })
    mocks.getUserQuota.mockResolvedValue({
      sessionsUsed: 2,
      sessionsLimit: 3,
      freeOpensRemaining: 0,
      periodEnd: "2026-10-01T00:00:00.000Z",
    })
  })

  it("reconciles a linked stale Free profile before resolving its quota", async () => {
    const staleProfile = profile({ stripe_customer_id: "cus_123" })
    const reconciledProfile = profile({
      subscription_tier: "pro",
      subscription_status: "active",
      stripe_customer_id: "cus_123",
    })
    mocks.profileGet.mockResolvedValue({ exists: true, data: () => staleProfile })
    mocks.syncSubscriptionFromStripe.mockResolvedValue(reconciledProfile)
    mocks.getUserQuota.mockResolvedValue({
      sessionsUsed: 2,
      sessionsLimit: 100,
      freeOpensRemaining: 0,
      periodEnd: "2026-10-01T00:00:00.000Z",
    })
    const { getAccountOverview } = await import("./overview.server")

    const result = await getAccountOverview("user-1")

    expect(mocks.syncSubscriptionFromStripe).toHaveBeenCalledWith("user-1")
    expect(mocks.getUserQuota).toHaveBeenCalledWith("user-1", reconciledProfile)
    expect(result).toMatchObject({
      status: "ready",
      overview: { profile: { subscription_tier: "pro" }, usage: { used: 2, limit: 100 } },
    })
  })

  it("returns reconciled streak and daily/weekly goals for Free accounts", async () => {
    const nowIso = new Date().toISOString()
    const todayKey = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date())

    mocks.profileGet.mockResolvedValue({
      exists: true,
      data: () => profile({ weekly_goal: 5 }),
    })
    mocks.learningStateGet.mockResolvedValue({
      exists: true,
      data: () => ({
        user_id: "user-1",
        streak_days: 4,
        longest_streak_days: 7,
        last_session_at: nowIso,
        daily_goal: 2,
        daily_activity_counts: { [todayKey]: 1 },
      }),
    })

    const { getAccountOverview } = await import("./overview.server")
    const result = await getAccountOverview("user-1")

    expect(result).toMatchObject({
      status: "ready",
      overview: {
        practice: {
          streakDays: 4,
          longestStreakDays: 7,
          todayCount: 1,
          dailyGoal: 2,
          weeklyCount: 1,
          weeklyGoal: 5,
          practicedToday: true,
        },
      },
    })
  })

  it("reconciles an expired streak to 0 while preserving longestStreakDays", async () => {
    mocks.learningStateGet.mockResolvedValue({
      exists: true,
      data: () => ({
        user_id: "user-1",
        streak_days: 5,
        longest_streak_days: 8,
        last_session_at: "2026-01-01T12:00:00.000Z",
      }),
    })

    const { getAccountOverview } = await import("./overview.server")
    const result = await getAccountOverview("user-1")

    expect(result).toMatchObject({
      status: "ready",
      overview: {
        practice: {
          streakDays: 0,
          longestStreakDays: 8,
          todayCount: 0,
          weeklyCount: 0,
          practicedToday: false,
        },
      },
    })
  })

  it("degrades gracefully when user_learning_state lookup fails", async () => {
    mocks.learningStateGet.mockRejectedValue(new Error("transient firestore timeout"))
    const { getAccountOverview } = await import("./overview.server")

    const result = await getAccountOverview("user-1")

    expect(result).toMatchObject({
      status: "ready",
      overview: {
        practice: {
          streakDays: 0,
          dailyGoal: 1,
          weeklyGoal: 3,
        },
      },
    })
    expect(mocks.loggerWarn).toHaveBeenCalled()
  })

  it("returns a missing-profile state instead of manufacturing a Free entitlement", async () => {
    mocks.profileGet.mockResolvedValue({ exists: false })
    const { getAccountOverview } = await import("./overview.server")

    const result = await getAccountOverview("user-1")

    expect(result.status).toBe("missing_profile")
    expect(mocks.getUserQuota).not.toHaveBeenCalled()
  })

  it("returns an unavailable state when the quota cannot be resolved", async () => {
    mocks.getUserQuota.mockResolvedValue(null)
    const { getAccountOverview } = await import("./overview.server")

    const result = await getAccountOverview("user-1")

    expect(result.status).toBe("unavailable")
    expect(mocks.loggerError).toHaveBeenCalledWith(
      "Account overview quota lookup failed",
      expect.objectContaining({ userId: "user-1" })
    )
  })
})
