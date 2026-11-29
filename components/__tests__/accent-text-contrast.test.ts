import { readFileSync } from "node:fs"
import { execSync } from "node:child_process"
import { describe, expect, it } from "vitest"

/**
 * --accent (#bd6a39) measures 3.74:1 as text on the light page, and white text on it measures
 * 3.97:1. Both fail WCAG AA for normal-size text. --accent-strong passes both (about 5.2:1 and
 * 5.5:1) and is identical to --accent in dark mode, so learner-facing code uses it for text.
 * bg-accent with dark text, borders, rings and tinted fills (bg-accent/10) stay correct.
 */
const files = execSync("git ls-files app components", { encoding: "utf8" })
  .split("\n")
  .filter((f) => f.endsWith(".tsx"))
  .filter((f) => !/^(app|components)\/admin\//.test(f))
  .filter((f) => !f.includes("__tests__") && !f.includes(".test."))
  // The landing hero needs owner sign-off before any change.
  .filter((f) => !f.startsWith("components/hero-section"))

const BARE_TEXT_ACCENT = /(?<![\w:-])(?:[a-z-]+:)*text-accent(?![\w-])/

describe("accent text contrast", () => {
  it("has files to check", () => {
    expect(files.length).toBeGreaterThan(100)
  })

  it("uses text-accent-strong, never bare text-accent, for text", () => {
    const offenders = files.filter((f) => {
      const lines = readFileSync(f, "utf8").split("\n")
      return lines.some((line) => {
        const m = line.match(BARE_TEXT_ACCENT)
        return m !== null && !m[0].startsWith("dark:")
      })
    })
    expect(offenders).toEqual([])
  })

  it("uses the accent tokens, never the hard-coded #c4703f, so both themes stay in step", () => {
    const offenders = files.filter((f) => /\[#c4703f\]/i.test(readFileSync(f, "utf8")))
    expect(offenders).toEqual([])
  })
})
