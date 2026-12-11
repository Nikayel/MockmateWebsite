/**
 * Tests for the chat error toast mapping.
 *
 * The bug: lib/quota-enforcement.ts returns a 429 carrying
 * `code: "QUOTA_EXCEEDED"` and a message written for a human, and the chat hook
 * discarded `data.code` and rendered every failure as a red toast titled
 * "Rate limit reached" with no link. A user who had just run out of sessions was
 * told they were being throttled, at the exact moment they were most willing to
 * pay. The 403 entitlement codes produced no toast at all, because the toast was
 * gated on status === 429.
 */

import { describe, expect, it } from "vitest"

import { buildChatErrorToast } from "../useInterviewChat"

describe("buildChatErrorToast", () => {
  it("surfaces the quota message and offers the upgrade path", () => {
    const result = buildChatErrorToast(429, {
      error: "Session limit exceeded",
      message:
        "You've used all 8 free sessions for this month. Upgrade to Pro for 100 sessions per month, a personalized roadmap, and spaced repetition.",
      code: "QUOTA_EXCEEDED",
    })

    expect(result).not.toBeNull()
    expect(result?.title).toBe("You've used this month's sessions")
    expect(result?.description).toContain("Upgrade to Pro")
    expect(result?.showUpgradeAction).toBe(true)
    // The old copy is what made this a dead end.
    expect(result?.title).not.toBe("Rate limit reached")
  })

  it("offers the upgrade path for a budget block too", () => {
    const result = buildChatErrorToast(429, {
      message: "You've hit this month's free AI usage limit.",
      code: "BUDGET_EXCEEDED",
    })

    expect(result?.showUpgradeAction).toBe(true)
  })

  it("labels a daily budget block as a budget block, not as throttling", () => {
    // Regression: DAILY_BUDGET_EXCEEDED was missing from the title map, so it
    // fell through to the plain-429 branch and told a user who had spent their
    // daily AI allowance that they were clicking too fast. Two refusals with
    // completely different remedies read as the same one.
    const result = buildChatErrorToast(429, {
      error: "Daily AI limit reached",
      message:
        "You've used today's AI allowance ($0.25). This resets at midnight UTC. Your monthly allowance is unaffected.",
      code: "DAILY_BUDGET_EXCEEDED",
    })

    expect(result?.title).toBe("You've used today's AI allowance")
    expect(result?.title).not.toBe("Too many requests")
    expect(result?.description).toContain("midnight UTC")
    // It clears on its own in hours and the monthly allowance is untouched, so
    // selling a plan here would be dishonest.
    expect(result?.showUpgradeAction).toBe(false)
  })

  it.each(["FREE_TRIAL_EXHAUSTED", "SUBSCRIPTION_INACTIVE", "PRO_REQUIRED"])(
    "still toasts %s, which arrives as a 403 and previously showed nothing",
    (code) => {
      const result = buildChatErrorToast(403, { code, message: "Upgrade to keep going." })

      expect(result).not.toBeNull()
      expect(result?.showUpgradeAction).toBe(true)
    }
  )

  it.each(["GLOBAL_CAPACITY_LIMIT", "SERVICE_UNAVAILABLE"])(
    "does not try to sell a plan for %s, which upgrading cannot fix",
    (code) => {
      const result = buildChatErrorToast(503, { code, message: "Please try again shortly." })

      expect(result).not.toBeNull()
      expect(result?.showUpgradeAction).toBe(false)
    }
  )

  it("does not offer an upgrade for an auth problem", () => {
    const result = buildChatErrorToast(401, {
      code: "AUTH_REQUIRED",
      message: "Please sign in to continue.",
    })

    expect(result?.showUpgradeAction).toBe(false)
  })

  it("treats an unlabelled 429 as ordinary throttling", () => {
    const result = buildChatErrorToast(429, { error: "Too many requests" })

    expect(result?.title).toBe("Too many requests")
    expect(result?.showUpgradeAction).toBe(false)
  })

  describe("ordinary server errors", () => {
    // These used to return null, on the reasoning that the failure already reached the
    // candidate through the transcript. What reached them was the raw error body rendered
    // as an interviewer message. The transcript no longer carries our failures at all, so
    // returning null here would leave the candidate with no signal whatsoever.
    it("still reaches the candidate", () => {
      expect(buildChatErrorToast(500, { error: "Internal error" })).not.toBeNull()
      expect(buildChatErrorToast(400, null)).not.toBeNull()
      expect(buildChatErrorToast(502, undefined)).not.toBeNull()
    })

    it("does not put words in the interviewer's mouth", () => {
      const result = buildChatErrorToast(500, { error: "Internal error" })

      expect(result.title).toBe("The interviewer couldn't respond")
      expect(result.showUpgradeAction).toBe(false)
    })

    it("offers a retry for a server fault but not for a bad request", () => {
      expect(buildChatErrorToast(500, { error: "Internal error" }).canRetry).toBe(true)
      expect(buildChatErrorToast(400, null).canRetry).toBe(false)
    })
  })

  describe("retryability", () => {
    it("offers a retry on throttling, which resolves on its own", () => {
      expect(buildChatErrorToast(429, { error: "Too many requests" }).canRetry).toBe(true)
    })

    it("does not offer a retry on a refusal, which would just repeat itself", () => {
      const result = buildChatErrorToast(403, {
        code: "SESSION_LIMIT_EXCEEDED",
        message: "Upgrade to keep going.",
      })

      expect(result.canRetry).toBe(false)
    })

    it("treats a request that never got an answer as retryable", () => {
      // Status 0 is the thrown-fetch path: a dropped connection usually is worth retrying.
      expect(buildChatErrorToast(0, null).canRetry).toBe(true)
    })
  })

  it("falls back to a neutral title for a code it has never seen", () => {
    const result = buildChatErrorToast(429, { code: "SOMETHING_NEW", message: "Nope." })

    // Unlabelled code, non-upgrade: handled by the plain 429 branch.
    expect(result?.title).toBe("Too many requests")
    expect(result?.showUpgradeAction).toBe(false)
  })

  it("ignores non-string code and message values rather than rendering [object Object]", () => {
    const result = buildChatErrorToast(429, {
      code: { nested: true },
      message: ["array"],
      error: "Too many requests",
    })

    expect(result?.title).toBe("Too many requests")
    expect(result?.description).toBe("Too many requests")
  })

  describe("the per-minute AI cap", () => {
    const capped = (tier?: string) =>
      buildChatErrorToast(429, {
        error: "Token limit exceeded. 240,000 tokens/minute for free tier.",
        code: "TOKEN_RATE_LIMIT_EXCEEDED",
        tier,
        retryAfter: 20,
      })

    it("offers Pro to a free user, since Pro's cap is ten times higher", () => {
      const result = capped("free")
      expect(result.showUpgradeAction).toBe(true)
      expect(result.canRetry).toBe(true)
      // The limiter's own wording is for logs, not for a candidate mid-question.
      expect(result.description).not.toContain("tokens/minute")
      expect(result.description).toContain("20 seconds")
      expect(result.description).toContain("10x")
    })

    it("only asks a Pro user to wait", () => {
      const result = capped("pro")
      expect(result.showUpgradeAction).toBe(false)
      expect(result.description).toContain("20 seconds")
      expect(result.description).not.toContain("Pro")
    })

    it("does not sell a plan to a guest, who has no account to upgrade", () => {
      expect(capped(undefined).showUpgradeAction).toBe(false)
    })
  })
})
