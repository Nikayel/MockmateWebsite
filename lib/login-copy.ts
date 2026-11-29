/**
 * Heading and subheading for /login.
 *
 * The page is both sign-in and sign-up (OAuth creates the account on first
 * use), so the copy must read right for a first-time visitor. Destinations are
 * described in words; a raw path like /learn/python/.../workspace means
 * nothing to the person being asked to sign in.
 */

export interface LoginCopy {
  heading: string
  subheading: string
}

const DESTINATIONS: Array<[test: (path: string) => boolean, words: string]> = [
  [
    (p) => p.startsWith("/learn/") && p.split("?")[0].endsWith("/workspace"),
    "this lesson's exercise",
  ],
  [(p) => p.startsWith("/learn"), "the course"],
  [(p) => p.startsWith("/interview"), "your interview round"],
  [(p) => p.startsWith("/sessions"), "your session report"],
  [(p) => p.startsWith("/dashboard"), "your dashboard"],
  [(p) => p.startsWith("/knowledge"), "your knowledge map"],
  [(p) => p.startsWith("/roadmap"), "your roadmap"],
  [(p) => p.startsWith("/upgrade"), "upgrading to Pro"],
]

export function describeLoginDestination(path: string | null): string | null {
  if (!path) return null
  for (const [test, words] of DESTINATIONS) {
    if (test(path)) return words
  }
  return null
}

export function getLoginCopy(input: {
  trialUsed: boolean
  redirectPath: string | null
  freeSessionsPerMonth: number
}): LoginCopy {
  if (input.trialUsed) {
    return {
      heading: "Your free session is done",
      subheading: `Create a free account to see your score and full report: ${input.freeSessionsPerMonth} full AI sessions a month, no card required.`,
    }
  }

  const destination = describeLoginDestination(input.redirectPath)
  return {
    heading: "Sign in or create a free account",
    subheading: destination
      ? `Free, no card required. You'll go straight to ${destination} after.`
      : "Free, no card required. Your rounds, scores, and course progress stay saved.",
  }
}
