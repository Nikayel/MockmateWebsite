import { describe, expect, it } from "vitest"
import { buildLimitReachedView, MAX_REDO_SUGGESTIONS } from "./limit-reached-view"

const base = {
  tier: "free" as const,
  used: 3,
  limit: 3,
  // Final instant of December in local time, as billing-period.ts writes it.
  periodEnd: new Date(2026, 11, 31, 23, 59, 59).toISOString(),
  scenariosStarted: ["a", "b", "c"],
}

describe("buildLimitReachedView", () => {
  it("states the real limit and the day the allowance comes back", () => {
    const view = buildLimitReachedView(base)
    expect(view.headline).toBe("You've used all 3 sessions for this period")
    expect(view.resetDate).toBe("January 1")
  })

  it("pitches Pro only to free users", () => {
    expect(buildLimitReachedView(base).showUpgrade).toBe(true)
    expect(buildLimitReachedView({ ...base, tier: "pro", limit: 100 }).showUpgrade).toBe(false)
    expect(buildLimitReachedView({ ...base, tier: "enterprise" }).showUpgrade).toBe(false)
  })

  it("offers the most recent rounds as free redos, deduped and capped", () => {
    const ids = ["a", "b", "c", "d", "e", "b"]
    const view = buildLimitReachedView({ ...base, scenariosStarted: ids })
    expect(MAX_REDO_SUGGESTIONS).toBe(4)
    expect(view.redoScenarioIds).toEqual(["e", "d", "c", "b"])
  })

  it("hides the reset date instead of printing Invalid Date", () => {
    expect(buildLimitReachedView({ ...base, periodEnd: "" }).resetDate).toBeNull()
  })
})
