import { describe, expect, it } from "vitest"
import { describeLoginDestination, getLoginCopy } from "../login-copy"

describe("getLoginCopy", () => {
  // Regression: the one sign-in page doubles as sign-up, and it greeted every
  // first-time visitor from "Create free account" with "Welcome back".
  it("does not greet visitors as returning users", () => {
    const copy = getLoginCopy({ trialUsed: false, redirectPath: null, freeSessionsPerMonth: 3 })
    expect(copy.heading).not.toMatch(/welcome back/i)
    expect(copy.heading).toBe("Sign in or create a free account")
    expect(copy.subheading).toContain("no card required")
  })

  it("names the destination in words, never as a raw path", () => {
    const copy = getLoginCopy({
      trialUsed: false,
      redirectPath: "/learn/python/fundamentals/py-l1-hello/workspace",
      freeSessionsPerMonth: 3,
    })
    expect(copy.subheading).toContain("this lesson's exercise")
    expect(copy.subheading).not.toContain("/learn")
  })

  it("keeps the trial-used copy for guests whose free session ended", () => {
    const copy = getLoginCopy({ trialUsed: true, redirectPath: null, freeSessionsPerMonth: 3 })
    expect(copy.heading).toBe("Your free session is done")
    expect(copy.subheading).toContain("3 full AI sessions a month")
  })
})

describe("describeLoginDestination", () => {
  it.each([
    ["/learn/system-design/foundations/sd-l1-load-balancing/workspace", "this lesson's exercise"],
    ["/learn/python", "the course"],
    ["/interview?track=dsa", "your interview round"],
    ["/sessions/abc123", "your session report"],
    ["/dashboard", "your dashboard"],
    ["/knowledge", "your knowledge map"],
    ["/roadmap/new", "your roadmap"],
    ["/upgrade", "upgrading to Pro"],
  ])("%s -> %s", (path, words) => {
    expect(describeLoginDestination(path)).toBe(words)
  })

  it("returns null for paths it has no words for", () => {
    expect(describeLoginDestination("/admin/users")).toBeNull()
    expect(describeLoginDestination(null)).toBeNull()
  })
})
