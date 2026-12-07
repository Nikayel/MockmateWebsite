import { describe, expect, it } from "vitest"
import { calculateBugfixEvidenceScore } from "../scoring"
import { BugfixSemanticScoreSchema, buildScorerPrompt } from "../semantic-scorer"
import type { BugfixEvidenceSummary, BugfixScoreBreakdown } from "../types"

/**
 * AI collaboration used to be a constant 50 everywhere. Rounds whose starting code was written
 * by an AI agent carry an agent-review rubric, and only those rounds score the dimension.
 */
const evidence: BugfixEvidenceSummary = {
  reproducedBeforeEditing: true,
  inspectedFiles: ["app/services/checkout_service.py"],
  inspectedTestOrDocs: ["AGENT_NOTES.md"],
  editedFiles: ["app/services/checkout_service.py"],
  expectedTouchedFiles: ["app/services/checkout_service.py"],
  overEditedFiles: [],
  hypothesisCount: 1,
  visibleTestsRun: 3,
  finalPassRate: 100,
  preventionExplained: true,
  rootCauseExplained: true,
  aiShortcutCount: 0,
  aiPartnerUseCount: 0,
}

const subScores = calculateBugfixEvidenceScore(evidence, { difficulty: "hard" })
const { overall: _overall, ...deterministicSubScores } = subScores as BugfixScoreBreakdown

const baseInput = {
  deterministicSubScores,
  evidenceSummary: evidence,
  rootCauseRubric: ["Explains why the retry charged twice"],
  bugDescription: "internal",
  conversationExcerpt: "USER: the agent only ran one test file.",
}

describe("agent review scoring", () => {
  it("keeps the neutral 50 when a round has no agent-review rubric", () => {
    const score = calculateBugfixEvidenceScore(evidence, {
      difficulty: "hard",
      semanticOverrides: { hypothesisQuality: 80 },
    })
    expect(score.aiCollaborationQuality).toBe(50)
  })

  it("uses the agent-review judgment when the scorer returns one", () => {
    const score = calculateBugfixEvidenceScore(evidence, {
      difficulty: "hard",
      semanticOverrides: { agentReviewQuality: 85 },
    })
    expect(score.aiCollaborationQuality).toBe(85)
  })

  it("asks for agentReviewQuality only when the rubric is present", () => {
    const without = buildScorerPrompt(baseInput)
    expect(without).not.toContain("agentReviewQuality")

    const withRubric = buildScorerPrompt({
      ...baseInput,
      agentReviewRubric: ["Ran the whole suite instead of trusting the agent's summary"],
    })
    expect(withRubric).toContain("AGENT REVIEW")
    expect(withRubric).toContain("Ran the whole suite instead of trusting the agent's summary")
    expect(withRubric).toContain('"agentReviewQuality": 0-100')
  })

  it("accepts scorer replies with or without the optional field", () => {
    const base = {
      hypothesisQuality: 70,
      rootCauseAccuracy: 70,
      preventionQuality: 70,
      communicationScore: 70,
    }
    expect(BugfixSemanticScoreSchema.safeParse(base).success).toBe(true)
    expect(BugfixSemanticScoreSchema.parse({ ...base, agentReviewQuality: 40 }).agentReviewQuality).toBe(40)
  })
})
