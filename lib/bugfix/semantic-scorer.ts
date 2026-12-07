import { z } from "zod"
import { generateAIResponseEdge, type EdgeUsageSink } from "@/lib/ai-providers-edge"
import type { BugfixEvidenceSummary } from "./types"
import type { BugfixScoreBreakdown } from "./types"

export const BugfixSemanticScoreSchema = z.object({
  hypothesisQuality: z.number().int().min(0).max(100),
  rootCauseAccuracy: z.number().int().min(0).max(100),
  preventionQuality: z.number().int().min(0).max(100),
  communicationScore: z.number().int().min(0).max(100),
  /** Only scored for rounds built on AI-written code (see agentReviewRubric). */
  agentReviewQuality: z.number().int().min(0).max(100).optional(),
  scoringRationale: z.string().max(500).optional(),
  rootCauseEvidence: z.string().trim().min(1).max(500).nullable().optional(),
})

export type BugfixSemanticScores = z.infer<typeof BugfixSemanticScoreSchema>

// Safe fallback — never throws, returns neutral scores on any failure.
// NEUTRAL means "the scorer could not judge" (AI call failed / bad output): the
// candidate spoke, we lost the signal, so we refuse to punish them for our outage.
export const BUGFIX_SEMANTIC_NEUTRAL: BugfixSemanticScores = {
  hypothesisQuality: 50,
  rootCauseAccuracy: 50,
  preventionQuality: 50,
  communicationScore: 50,
}

// SILENT is different: the transcript provably contains no candidate turn, so the
// hypothesis / root cause / prevention were genuinely never stated. That is earned
// evidence of absence, not missing signal — score it low, never the neutral 50
// (which used to hand silent sessions an unearned 50 on 28% of the total).
export const BUGFIX_SEMANTIC_SILENT: BugfixSemanticScores = {
  hypothesisQuality: 10,
  rootCauseAccuracy: 10,
  preventionQuality: 10,
  communicationScore: 5,
}

export interface BugfixSemanticScorerInput {
  deterministicSubScores: Omit<BugfixScoreBreakdown, "overall">
  evidenceSummary: BugfixEvidenceSummary
  rootCauseRubric: string[]
  bugDescription: string
  /**
   * Present only for rounds whose starting code was written by an AI agent. Each item is
   * something a careful reviewer of that agent's work would do (run the whole suite rather
   * than trust "tests pass", question a weakened assertion). Absent means aiCollaborationQuality
   * stays unassessed.
   */
  agentReviewRubric?: string[]
  workspaceEvidence?: string
  conversationExcerpt: string
}

/** Characters of transcript sent to the scorer. ~1.5k tokens, once per session. */
export const BUGFIX_TRANSCRIPT_BUDGET = 6000

/** Includes GPT reasoning tokens as well as the small visible JSON response. */
export const BUGFIX_SEMANTIC_MAX_TOKENS = 1024

/**
 * Fit a transcript to `budget` while keeping BOTH ends.
 *
 * The three scored language dimensions sit at opposite ends of a session: the hypothesis
 * is stated early, the root cause and prevention at the debrief. Truncating from either
 * side drops a dimension's only evidence and scores it 0 for a candidate who did state it.
 * So keep a head and a tail and mark the elision.
 */
export function fitTranscript(transcript: string, budget = BUGFIX_TRANSCRIPT_BUDGET): string {
  if (transcript.length <= budget) return transcript

  const marker = "\n\n[... middle of the session omitted for length ...]\n\n"
  const keep = budget - marker.length
  if (keep <= 0) return transcript.slice(0, budget)

  // Favor the tail: the debrief carries two of the three dimensions.
  const head = Math.floor(keep * 0.4)
  const tail = keep - head
  return `${transcript.slice(0, head)}${marker}${transcript.slice(-tail)}`
}

export async function scoreBugfixSemantics(
  input: BugfixSemanticScorerInput,
  /**
   * Where to report what this scoring call spent. Optional so existing callers keep
   * working, but the streaming feedback route passes it: without a sink this call
   * bills nobody and stays invisible to the ledger, the per-user budget and the
   * daily kill switch.
   */
  onUsage?: EdgeUsageSink
): Promise<BugfixSemanticScores> {
  try {
    const prompt = buildScorerPrompt(input)

    const response = await generateAIResponseEdge(
      "You score debugging interviews. Return ONLY valid JSON matching the specified schema. No prose, no markdown.",
      prompt,
      {
        maxTokens: BUGFIX_SEMANTIC_MAX_TOKENS,
        temperature: 0,
        reasoningEffort: "medium",
        onUsage,
      }
    )

    const jsonMatch = response.text.match(/\{[\s\S]*\}/)
    if (!jsonMatch) {
      console.warn("[Bugfix Semantic Scorer] No JSON in model reply; using neutral scores")
      return BUGFIX_SEMANTIC_NEUTRAL
    }

    const parsed = JSON.parse(jsonMatch[0])
    const result = BugfixSemanticScoreSchema.safeParse(parsed)
    if (!result.success) {
      console.warn("[Bugfix Semantic Scorer] Reply failed schema; using neutral scores")
    }
    return result.success ? result.data : BUGFIX_SEMANTIC_NEUTRAL
  } catch (error) {
    console.warn("[Bugfix Semantic Scorer] Scoring call failed; using neutral scores", error)
    return BUGFIX_SEMANTIC_NEUTRAL
  }
}

/**
 * Render the candidate's reasoning for the scorer.
 *
 * The session used to carry three textareas (Hypothesis / Root cause / Prevention) whose
 * contents landed on the evidence summary. They are gone: a real debugging round does not
 * hand you a form, you say these things to the interviewer. So the transcript is now the
 * primary evidence, and these fields are only ever populated by a legacy session restored
 * from Firestore. Render them when present so old sessions score as they always did.
 */
function renderCandidateReasoning(e: BugfixEvidenceSummary): string {
  const written = [
    ["Hypothesis", e.hypothesisText],
    ["Root cause", e.rootCauseText],
    ["Prevention", e.preventionText],
  ].filter(([, text]) => Boolean(text?.trim()))

  if (written.length === 0) {
    return `[This session captured no written notes. The candidate states their hypothesis, root
cause, and prevention by TALKING TO THE INTERVIEWER, so score those three dimensions from the
transcript below. Absence of a written note is NOT evidence of absence -- read the transcript.]`
  }

  return written.map(([label, text]) => `${label}: "${text}"`).join("\n")
}

function renderAgentReview(rubric: string[] | undefined): { section: string; field: string } {
  if (!rubric || rubric.length === 0) return { section: "", field: "" }
  return {
    section: `
═══ AGENT REVIEW (this round's starting code was written by an AI coding agent) ═══
The agent's notes claim the work is done and tested. A strong candidate treats those claims as
unverified. Score agentReviewQuality on these behaviors, from the transcript and the evidence:
${rubric.map((r, i) => `  ${i + 1}. ${r}`).join("\n")}

- agentReviewQuality: Did the candidate verify the agent's claims instead of trusting them?
                      (0=never questioned the agent's work, 50=caught one problem with its claims,
                       90+=checked its claims systematically and explained what it got wrong)
`,
    field: `\n  "agentReviewQuality": 0-100,`,
  }
}

export function buildScorerPrompt(input: BugfixSemanticScorerInput): string {
  const { deterministicSubScores: d, evidenceSummary: e, rootCauseRubric, bugDescription } = input
  const agentReview = renderAgentReview(input.agentReviewRubric)

  return `
You are scoring a candidate's bugfix session. You have 7 pre-computed deterministic signal
scores and must produce 4 semantic scores that require language understanding.

═══ DETERMINISTIC SIGNALS (computed from observable behavior) ═══
- Reproduced bug before editing:    ${d.reproductionDiscipline}/100
- Codebase navigation (files read): ${d.codebaseNavigation}/100
- Evidence gathering (tests/docs):  ${d.evidenceGathering}/100
- Minimal fix quality (right files):${d.minimalFixQuality}/100
- Verification discipline (tests):  ${d.verificationDiscipline}/100
- Over-edit control (no thrashing): ${d.overEditControl}/100
- AI collaboration quality:         ${d.aiCollaborationQuality}/100

═══ GROUND TRUTH (what a correct answer looks like) ═══
Root cause rubric (ALL must be addressed for full credit):
${rootCauseRubric.map((r, i) => `  ${i + 1}. ${r}`).join("\n")}

Bug description (internal ground truth, do NOT echo in output):
  ${bugDescription}

═══ CANDIDATE'S WRITTEN NOTES (legacy sessions only) ═══
${renderCandidateReasoning(e)}

═══ CONVERSATION TRANSCRIPT (the primary evidence) ═══
${input.workspaceEvidence || "[No original/current workspace evidence supplied; do not infer authorship.]"}

${input.conversationExcerpt || "[no conversation]"}

Speaker attribution is mandatory: AI_PARTNER is Sparra advice, not candidate reasoning. Assess what the candidate independently questioned, explained and verified; baseline code is not candidate-authored.

═══ SCORING TASK ═══
Score 0-100 on each dimension. Use the ground truth rubric strictly for rootCauseAccuracy.

Read the transcript for the candidate's reasoning. They are not asked to fill in a form, so a
hypothesis stated in conversation ("I think the dedup key is per-stream, so a cross-replica
event double counts") counts in full. Reason stated informally still counts. Only score 0 when
the candidate genuinely never expressed the idea.

- hypothesisQuality:  Was the hypothesis specific, plausible, and connected to the actual bug?
                      (0=never stated one, 40=vague guess, 70=reasonable theory, 90+=correct+specific)
- rootCauseAccuracy:  Does their root cause explanation satisfy the rubric criteria above?
                      (0=missing/wrong, 50=partially correct, 90+=matches all rubric points)
- preventionQuality:  Is their prevention idea actionable and technically sound?
                      (0=never raised, 40=generic advice, 70=specific, 90+=production-ready pattern)
- communicationScore: Did the candidate articulate their debugging process clearly throughout?
                      (0=silent, 50=minimal, 90+=clear narration)
${agentReview.section}
Return ONLY this JSON:
{
  "hypothesisQuality": 0-100,
  "rootCauseAccuracy": 0-100,
  "preventionQuality": 0-100,
  "communicationScore": 0-100,${agentReview.field}
  "rootCauseEvidence": "exact quote from a CANDIDATE turn supporting the root cause assessment, or null if none was stated",
  "scoringRationale": "one sentence explaining the rootCauseAccuracy score"
}`.trim()
}
