/**
 * Facts about how much the candidate actually did, handed to the feedback model so it calls out
 * a rushed or empty submission instead of dressing it up.
 *
 * Why this exists: on 2026-12-07 a candidate submitted a bugfix round after 36 seconds with no
 * code change and no message to the interviewer. The report opened "You reproduced the
 * baseline" and listed running the suite (15/26 passing on the starter code) under What Worked.
 * The model was never told the session length, and nothing said the passing tests were not the
 * candidate's work.
 */

/** Sessions shorter than this get the effort notice even when code changed. */
export const SHORT_SESSION_SECONDS = 5 * 60

export interface SubmissionEffort {
  /** Wall-clock seconds in the session. Missing or non-positive means unknown. */
  elapsedSeconds?: number
  candidateMessageCount: number
  /** Bugfix only: true when evidence shows no editable file changed. */
  noFixSubmitted?: boolean
}

function describeDuration(seconds: number): string {
  if (seconds < 90) return `${Math.round(seconds)} seconds`
  return `${Math.round(seconds / 60)} minutes`
}

/**
 * The prompt block, or "" when the session shows no effort problem worth naming.
 *
 * Fires on a no-fix bugfix submission, or on any session under SHORT_SESSION_SECONDS. A long
 * silent session that did fix something is left to the existing communication gate.
 */
export function buildSubmissionEffortNotice(effort: SubmissionEffort): string {
  const seconds =
    typeof effort.elapsedSeconds === "number" &&
    Number.isFinite(effort.elapsedSeconds) &&
    effort.elapsedSeconds > 0
      ? effort.elapsedSeconds
      : undefined
  const short = seconds !== undefined && seconds < SHORT_SESSION_SECONDS
  const noFix = effort.noFixSubmitted === true
  const silent = effort.candidateMessageCount === 0
  if (!noFix && !short) return ""

  const facts = [
    seconds !== undefined
      ? `- Time in session: ${describeDuration(seconds)}${short ? " (under 5 minutes)" : ""}`
      : null,
    `- Messages the candidate sent the interviewer: ${effort.candidateMessageCount}`,
    noFix ? "- Code changed: none. No editable file was modified, so nothing was fixed." : null,
  ].filter(Boolean)

  const missing = [
    noFix ? "changing any code" : null,
    silent ? "saying anything to the interviewer" : null,
  ].filter(Boolean)
  const when = seconds !== undefined ? `after ${describeDuration(seconds)} ` : ""

  const rules = [
    missing.length > 0
      ? `- Open the TL;DR by stating this plainly, for example: "You submitted ${when}without ${missing.join(" or ")}." Be direct and factual, never insulting, and do not soften it into praise.`
      : `- The TL;DR must say the session lasted only ${describeDuration(seconds ?? 0)}, then judge whether the work shows real understanding at that speed.`,
    noFix
      ? "- Every passing test came from the starter code. Do not present the pass count, or running the suite, as progress or as a strength."
      : null,
    noFix || silent
      ? "- What Worked gets ONE line naming only what they actually did (for example, opening the ticket). Do not invent strengths."
      : null,
    noFix || silent
      ? "- Fix Next starts with what an interviewer needs to see: state a hypothesis out loud, change the code, rerun the tests, and explain the result."
      : null,
    !noFix && short
      ? "- A fast fix can be real. Credit what the tests show, but if they never explained it, say an interviewer could not tell understanding from a lucky patch."
      : null,
  ].filter(Boolean)

  return `
SUBMISSION EFFORT (measured from the session record; this overrides the format guidance):
${facts.join("\n")}
HOW THE FEEDBACK MUST HANDLE IT:
${rules.join("\n")}
`
}
