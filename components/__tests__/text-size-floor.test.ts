import { readFileSync } from "node:fs"
import { execSync } from "node:child_process"
import { describe, expect, it } from "vitest"

/**
 * Body UI text stays at 12px (text-xs) or larger. 10px and 11px labels had spread to more than 300
 * places, most of them badges, metadata and captions people need to read.
 *
 * Exempt: miniature product mock-ups that render a whole screen at reduced scale, and SVG diagrams
 * whose labels are fitted to drawn geometry.
 */
const EXEMPT = [
  /^components\/landing\//,
  /^components\/pricing\/SessionPreview/,
  /^components\/tutorials\/diagrams\//,
  /^app\/knowledge\/_components\/viz\//,
  /^components\/hero-section/,
]

const files = execSync("git ls-files app components", { encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.tsx?$/.test(f))
  .filter((f) => !/^(app|components)\/admin\//.test(f))
  .filter((f) => !f.includes("__tests__") && !f.includes(".test."))
  .filter((f) => !EXEMPT.some((re) => re.test(f)))

describe("text size floor", () => {
  it("has files to check", () => {
    expect(files.length).toBeGreaterThan(100)
  })

  it("uses text-xs or larger instead of 10px and 11px text", () => {
    const offenders = files.filter((f) => /text-\[(10|11)px\]/.test(readFileSync(f, "utf8")))
    expect(offenders).toEqual([])
  })
})
