/**
 * WCAG AA guard for the warm-white default coding workspace palette
 * (app/interview/workspace.css & components/editor/editor-theme.ts).
 */
import { describe, expect, it } from "vitest"
import { contrastRatio } from "@/lib/ui/wcag-contrast"

const AA_NORMAL = 4.5

const CANVAS = "#f7f3eb"
const EDITOR = "#fffdf9"
const CARD = "#ffffff"

describe("coding workspace warm-white light palette (WCAG AA)", () => {
  it("keeps foreground and muted text legible on canvas, cards, and editor", () => {
    for (const surface of [CANVAS, EDITOR, CARD]) {
      expect(contrastRatio("#1c232b", surface)).toBeGreaterThanOrEqual(AA_NORMAL)
      expect(contrastRatio("#5c5852", surface)).toBeGreaterThanOrEqual(AA_NORMAL)
      expect(contrastRatio("#9b502a", surface)).toBeGreaterThanOrEqual(AA_NORMAL)
      expect(contrastRatio("#1d6e48", surface)).toBeGreaterThanOrEqual(AA_NORMAL)
    }
  })

  it("keeps every light-mode syntax token legible on the warm-white editor surface", () => {
    const syntaxTokens: Record<string, string> = {
      comment: "#6b675e",
      keyword: "#9a461f",
      string: "#1d6e48",
      number: "#875815",
      function: "#1d4f7a",
      type: "#68477a",
      variable: "#1c232b",
      property: "#3b4652",
      punct: "#5e625b",
      invalid: "#b23333",
    }

    for (const [role, hex] of Object.entries(syntaxTokens)) {
      expect(contrastRatio(hex, EDITOR), `token ${role} (${hex})`).toBeGreaterThanOrEqual(AA_NORMAL)
    }
  })

  it("keeps chat bubble text legible over incoming and outgoing surfaces", () => {
    expect(contrastRatio("#1c232b", "#ffffff")).toBeGreaterThanOrEqual(AA_NORMAL)
    expect(contrastRatio("#4a2e1b", "#f1e4d6")).toBeGreaterThanOrEqual(AA_NORMAL)
  })
})
