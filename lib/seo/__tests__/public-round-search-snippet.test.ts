// @vitest-environment node
/**
 * How each round shows up in search results. Titles past about 60 characters and descriptions
 * past about 160 are cut off, and a description that stops on "…" reads as broken. Language twins
 * must point at one primary page so the near-identical pair does not compete with itself.
 */
import { describe, expect, it } from "vitest"
import {
  canonicalPublicRoundId,
  getPublicRoundById,
  listPublicRounds,
  publicRoundMetadata,
  publicRoundMetaDescription,
  publicRoundPath,
  publicRoundSeoTitle,
  SEO_DESCRIPTION_MAX,
  SEO_TITLE_MAX,
} from "../public-round"

const rounds = listPublicRounds()

describe("round search snippets", () => {
  it.each(rounds.map((r) => [r.id, r] as const))("%s fits a results page", (_id, round) => {
    expect(publicRoundSeoTitle(round).length).toBeLessThanOrEqual(SEO_TITLE_MAX)
    const description = publicRoundMetaDescription(round)
    expect(description.length).toBeLessThanOrEqual(SEO_DESCRIPTION_MAX)
    expect(description).not.toMatch(/…$/)
    expect(description).toMatch(/[.!?)"']$/)
  })

  it("sets the search title as absolute so the brand suffix is never doubled", () => {
    const round = rounds[0]
    expect(publicRoundMetadata(round).title).toEqual({ absolute: publicRoundSeoTitle(round) })
  })

  it("points each language twin's canonical at an existing primary round", () => {
    const twins = rounds.filter((r) => canonicalPublicRoundId(r.id) !== r.id)
    expect(twins.length).toBeGreaterThan(0)
    for (const twin of twins) {
      const primaryId = canonicalPublicRoundId(twin.id)
      expect(getPublicRoundById(primaryId)).toBeDefined()
      expect(canonicalPublicRoundId(primaryId)).toBe(primaryId)
      const canonical = String(publicRoundMetadata(twin).alternates?.canonical)
      expect(canonical.endsWith(publicRoundPath(primaryId))).toBe(true)
    }
  })
})
