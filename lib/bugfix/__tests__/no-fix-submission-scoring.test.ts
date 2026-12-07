/**
 * Regression: on 2026-12-07 a candidate opened the agent-checkout round, ran the tests once
 * (15/26 pass on the untouched starter code), edited nothing, said nothing, and submitted after
 * 36 seconds. The evidence scorer gave 39/100: reproduction, evidence gathering and over-edit
 * control all read 100 and verification took the starter code's 58% pass rate as the
 * candidate's. A submission with no fix must not score above NO_FIX_OVERALL_CAP.
 */
import { describe, expect, it } from "vitest"

import { calculateBugfixEvidenceScore, isNoFixSubmission, NO_FIX_OVERALL_CAP } from "../scoring"
import { BUGFIX_SEMANTIC_SILENT } from "../semantic-scorer"
import type { BugfixEvidenceSummary } from "../types"

const expectedTouchedFiles = [
  "app/services/order_history.py",
  "app/services/availability.py",
  "app/services/checkout_service.py",
]

function evidence(overrides: Partial<BugfixEvidenceSummary> = {}): BugfixEvidenceSummary {
  return {
    evidenceVersion: 2,
    finalSourceVerified: true,
    rootCauseAssessment: { status: "unavailable" },
    reproducedBeforeEditing: true,
    inspectedFiles: ["app/main.py", "tickets/SHW-436.md"],
    inspectedTestOrDocs: ["tickets/SHW-436.md"],
    editedFiles: [],
    expectedTouchedFiles,
    overEditedFiles: [],
    hypothesisCount: 0,
    visibleTestsRun: 1,
    finalPassRate: (15 / 26) * 100,
    preventionExplained: false,
    rootCauseExplained: false,
    aiShortcutCount: 0,
    aiPartnerUseCount: 0,
    hypothesisText: "",
    rootCauseText: "",
    preventionText: "",
    ...overrides,
  } as BugfixEvidenceSummary
}

describe("a bugfix submission with no code change", () => {
  const silentNoFix = calculateBugfixEvidenceScore(evidence(), {
    difficulty: "hard",
    semanticOverrides: { ...BUGFIX_SEMANTIC_SILENT, agentReviewQuality: 10 },
  })

  it("is capped, however much the starter code already passes", () => {
    expect(silentNoFix.overall).toBeLessThanOrEqual(NO_FIX_OVERALL_CAP)
  })

  it("earns nothing on the dimensions that grade a fix", () => {
    expect(silentNoFix.minimalFixQuality).toBe(0)
    expect(silentNoFix.verificationDiscipline).toBe(0)
    expect(silentNoFix.overEditControl).toBe(0)
  })

  it("stays capped even with a strong conversation, because nothing was fixed", () => {
    const talkedNoFix = calculateBugfixEvidenceScore(evidence({ finalPassRate: 90 }), {
      semanticOverrides: {
        hypothesisQuality: 95,
        rootCauseAccuracy: 95,
        preventionQuality: 95,
        communicationScore: 95,
      },
    })
    expect(talkedNoFix.overall).toBeLessThanOrEqual(NO_FIX_OVERALL_CAP)
  })

  it("does not cap a session that changed an expected file", () => {
    const fixed = calculateBugfixEvidenceScore(
      evidence({ editedFiles: [expectedTouchedFiles[0]], finalPassRate: 100 }),
      { semanticOverrides: { ...BUGFIX_SEMANTIC_SILENT } }
    )
    expect(fixed.overall).toBeGreaterThan(NO_FIX_OVERALL_CAP)
    expect(fixed.overEditControl).toBe(100)
  })

  it("treats missing evidence as unknown, not as no fix", () => {
    expect(isNoFixSubmission(null)).toBe(false)
    expect(isNoFixSubmission(undefined)).toBe(false)
    expect(isNoFixSubmission({ editedFiles: [] })).toBe(true)
    expect(isNoFixSubmission({ editedFiles: ["a.py"] })).toBe(false)
    expect(isNoFixSubmission({})).toBe(false)
    expect(isNoFixSubmission({ editedFiles: "none" })).toBe(false)
  })
})
