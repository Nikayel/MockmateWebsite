/**
 * Classify one line of pytest-style stdout so the console can tint it like a terminal.
 * Pure and presentation-only: the result picks a colour class and changes nothing else.
 */
export type ConsoleLineKind = "error" | "success" | "warning" | "rule" | "plain"

// "=== 2 failed, 9 passed in 0.41s ===" (the "=" bars are optional in quiet mode).
const SUMMARY_BAR = /^=*\s*(?:\d+\s+\w+(?:,\s*)?)+.*\bin\s+[\d.]+s\b/
const RULE = /^\s*(?:={3,}|_{3,}|-{3,})/
const ERROR_PREFIX = /^(?:FAILED|ERROR|CRITICAL)\b|^E\s|^Traceback \(most recent call last\)/
const HIDDEN_CHECKS = /^hidden checks:\s*(\d+)\s+of\s+\d+\s+failed/i

export function classifyConsoleLine(line: string): ConsoleLineKind {
  const text = line.trimEnd()

  if (SUMMARY_BAR.test(text) && /\b(?:passed|failed|errors?)\b/.test(text)) {
    return /\b(?:failed|errors?)\b/.test(text) ? "error" : "success"
  }
  if (RULE.test(text)) return "rule"
  if (ERROR_PREFIX.test(text)) return "error"
  if (/^PASSED\b/.test(text)) return "success"
  if (/^WARNING\b/.test(text)) return "warning"

  const hidden = HIDDEN_CHECKS.exec(text)
  if (hidden) return Number(hidden[1]) > 0 ? "error" : "success"

  return "plain"
}
