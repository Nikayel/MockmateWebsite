import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { buildSessionProvenance, hashScenarioContent, MEASUREMENT_VERSION } from "../provenance"

describe("session provenance", () => {
  it("hashes content, not property order", () => {
    expect(hashScenarioContent({ a: 1, b: [1, { c: 2, d: 3 }] })).toBe(
      hashScenarioContent({ b: [1, { d: 3, c: 2 }], a: 1 })
    )
    expect(hashScenarioContent({ a: 1 })).not.toBe(hashScenarioContent({ a: 2 }))
  })

  it("stamps a real round with its content hash and the scoring version", async () => {
    const p = await buildSessionProvenance("bugfix-onboarding", new Date("2026-11-29T00:00:00Z"))
    expect(p.scenario_id).toBe("bugfix-onboarding")
    expect(p.scenario_content_hash).toMatch(/^[0-9a-f]{64}$/)
    expect(p.measurement_version).toBe(MEASUREMENT_VERSION)
    expect(p.stamped_at).toBe("2026-11-29T00:00:00.000Z")
    expect(Object.values(p.model_pins).every((m) => typeof m === "string" && m)).toBe(true)
  })

  it("records an unknown or missing round as null instead of failing the save", async () => {
    expect((await buildSessionProvenance("no-such-round")).scenario_content_hash).toBeNull()
    expect((await buildSessionProvenance(undefined)).scenario_id).toBeNull()
  })

  // Every write that sets a score must stamp what produced it, or old and new scores mix silently.
  it.each([
    "lib/user-metrics/persist-final.ts",
    "app/api/feedback/persist/route.ts",
    "app/api/guest-session/route.ts",
  ])("%s stamps provenance where it saves a score", (file) => {
    expect(readFileSync(file, "utf8")).toMatch(/provenance\s*[:=]\s*await buildSessionProvenance\(/)
  })
})
