import { readFileSync } from "node:fs"
import { execSync } from "node:child_process"
import { describe, expect, it } from "vitest"

/**
 * Success, warning and error states draw from --success, --warning and --destructive, which are
 * tuned per theme. Raw palette shades were picked for one theme: text-amber-400 is readable on the
 * dark page and fails WCAG AA on the light one, and the light/dark pairs drifted apart file by file.
 * Gradients (from-/via-/to-) are decorative and stay out of scope.
 */
const files = execSync("git ls-files app components", { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f))
  .filter((f) => !/^(app|components)\/admin\//.test(f))
  .filter((f) => !f.includes("__tests__") && !f.includes(".test."))
  // The landing hero needs owner sign-off before any change.
  .filter((f) => !f.startsWith("components/hero-section"))

const RAW_STATUS =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:text|bg|border|ring|fill|stroke|divide|outline|decoration)-(?:red|rose|green|emerald|amber|yellow)-\d{2,3}(?:\/\d+)?(?![\w-])/

// Neutrals were the same story: gray-900 cards and gray-300 text from an older dark-only design
// rendered as dark islands on the light page. card, muted, border and the foregrounds cover them.
const RAW_NEUTRAL =
  /(?<![\w-])(?:[a-z0-9-]+:)*(?:text|bg|border|ring|fill|stroke|divide|outline)(?:-[trblxy])?-(?:gray|slate|zinc|neutral|stone)-\d{2,3}(?:\/\d+)?(?![\w-])/

describe("status color tokens", () => {
  it("has files to check", () => {
    expect(files.length).toBeGreaterThan(100)
  })

  it("uses success, warning and destructive tokens, never raw status palette shades", () => {
    const offenders = files.filter((f) => RAW_STATUS.test(readFileSync(f, "utf8")))
    expect(offenders).toEqual([])
  })

  it("uses card, muted, border and foreground tokens, never raw neutral palette shades", () => {
    const offenders = files.filter((f) => RAW_NEUTRAL.test(readFileSync(f, "utf8")))
    expect(offenders).toEqual([])
  })
})
