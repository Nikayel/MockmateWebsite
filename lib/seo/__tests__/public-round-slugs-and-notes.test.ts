// @vitest-environment node
import { describe, expect, it } from "vitest"

import nextConfig from "../../../next.config.mjs"
import {
  canonicalPublicRoundId,
  getPublicRoundBySlug,
  listPublicRounds,
  publicRoundMetadata,
  publicRoundPath,
} from "../public-round"
import { ROUND_NOTES } from "../round-notes"
import { ROUND_SLUG_RENAMES } from "../round-slugs.mjs"

const COMPANY_NAMES = /palantir|datadog|stripe|foundry/i

describe("public round URLs and copy name no other company", () => {
  it.each(listPublicRounds().map((r) => [r.id, r] as const))("%s", (_id, round) => {
    const meta = publicRoundMetadata(round)
    expect(publicRoundPath(round.id)).not.toMatch(COMPANY_NAMES)
    expect(String(meta.alternates?.canonical)).not.toMatch(COMPANY_NAMES)
    for (const text of [round.title, round.summary, round.incidentBrief, round.focus]) {
      expect(text).not.toMatch(COMPANY_NAMES)
    }
  })

  it("resolves every slug back to its round", () => {
    for (const round of listPublicRounds()) {
      const slug = publicRoundPath(round.id).split("/").pop()!
      expect(getPublicRoundBySlug(slug)?.id).toBe(round.id)
    }
  })

  it("permanently redirects every renamed round's old URL to its new one", async () => {
    const redirects = await nextConfig.redirects()
    for (const [id, slug] of Object.entries(ROUND_SLUG_RENAMES)) {
      expect(redirects).toContainEqual(
        expect.objectContaining({
          source: `/rounds/debugging/${id}`,
          destination: `/rounds/debugging/${slug}`,
          permanent: true,
        })
      )
    }
  })
})

describe("round notes", () => {
  const primaries = listPublicRounds().filter((r) => canonicalPublicRoundId(r.id) === r.id)

  it("gives every round a note of its own", () => {
    for (const round of listPublicRounds()) {
      expect(round.focus.length, `${round.id} needs a note in round-notes.ts`).toBeGreaterThan(200)
      expect(round.focus, round.id).not.toMatch(/[—–]/)
    }
    expect(new Set(primaries.map((r) => r.focus)).size).toBe(primaries.length)
  })

  it("has no note for a round that no longer exists", () => {
    const ids = new Set(listPublicRounds().map((r) => r.id))
    expect(Object.keys(ROUND_NOTES).filter((id) => !ids.has(id))).toEqual([])
  })
})
