import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/components/header", () => ({ Header: () => null }))
vi.mock("@/components/footer", () => ({ Footer: () => null }))

import DebuggingRoundsHubPage, { metadata } from "@/app/rounds/debugging/page"
import {
  DEBUGGING_ROUNDS_HUB_PATH,
  listPublicRounds,
  publicRoundPath,
} from "@/lib/seo/public-round"
import { SITE_ORIGIN } from "@/lib/seo/site"

describe("/rounds/debugging hub page", () => {
  const html = renderToStaticMarkup(<DebuggingRoundsHubPage />)
  const rounds = listPublicRounds()

  it("declares indexable metadata with its own canonical URL", () => {
    expect(metadata.title).toBe("Debugging Interview Rounds")
    expect(metadata.alternates?.canonical).toBe(`${SITE_ORIGIN}${DEBUGGING_ROUNDS_HUB_PATH}`)
    expect(metadata.robots).toBeUndefined()
    expect(typeof metadata.description).toBe("string")
    expect(metadata.description!.length).toBeLessThanOrEqual(160)
  })

  it("lists every debugging round grouped by Easy, Medium, and Hard with links", () => {
    expect(html).toContain("Easy")
    expect(html).toContain("Medium")
    expect(html).toContain("Hard")

    for (const round of rounds) {
      expect(html, `missing link for ${round.id}`).toContain(`href="${publicRoundPath(round.id)}"`)
      expect(html, `missing time for ${round.id}`).toContain(`${round.estimatedMinutes} min`)
      expect(html, `missing type for ${round.id}`).toContain(round.type)
    }
  })

  it("links to the bug-fix practice guide and includes CollectionPage + BreadcrumbList JSON-LD", () => {
    expect(html).toContain('href="/guides/how-to-practice-bug-fix-interviews"')

    const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    expect(scripts).toHaveLength(2)
    const types = scripts.map((match) => JSON.parse(match[1])["@type"])
    expect(types).toContain("BreadcrumbList")
    expect(types).toContain("CollectionPage")
  })

  it("contains no em dashes or en dashes", () => {
    expect(html).not.toMatch(/[—–]/)
  })
})
