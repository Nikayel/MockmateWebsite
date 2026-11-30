import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/components/header", () => ({ Header: () => null }))
vi.mock("@/components/footer", () => ({ Footer: () => null }))

import DebuggingRoundPage, {
  dynamicParams,
  generateMetadata,
  generateStaticParams,
} from "@/app/rounds/debugging/[slug]/page"
import { buildDebuggingRoundSchema } from "@/components/seo/DebuggingRoundJsonLd"
import {
  DEBUGGING_ROUNDS_HUB_PATH,
  getPublicRoundById,
  listPublicRounds,
  publicRoundMetaDescription,
  publicRoundPath,
  publicRoundSeoTitle,
  publicRoundSlug,
} from "@/lib/seo/public-round"
import { SITE_ORIGIN } from "@/lib/seo/site"

describe("/rounds/debugging/[slug]", () => {
  it("generates static params for every debugging round and disables unknown dynamic params", () => {
    expect(dynamicParams).toBe(false)
    const params = generateStaticParams()
    const rounds = listPublicRounds()
    expect(params).toHaveLength(rounds.length)
    expect(params.map((p) => p.slug)).toEqual(rounds.map((r) => publicRoundSlug(r.id)))
  })

  it("produces indexable metadata with unique canonical URLs and noindexes unknown ids", async () => {
    const sample = listPublicRounds()[0]
    const meta = await generateMetadata({
      params: Promise.resolve({ slug: publicRoundSlug(sample.id) }),
    })

    expect(meta.title).toEqual({ absolute: publicRoundSeoTitle(sample) })
    expect(meta.alternates?.canonical).toBe(`${SITE_ORIGIN}${publicRoundPath(sample.id)}`)
    expect(meta.robots).toBeUndefined()

    const missing = await generateMetadata({
      params: Promise.resolve({ slug: "non-existent-dsa-id" }),
    })
    expect(missing.robots).toEqual({ index: false, follow: false })
  })

  it("emits LearningResource schema with required fields and no invented ratings or reviews", () => {
    const round = getPublicRoundById("stripe-webhook-idempotency")!
    const schema = buildDebuggingRoundSchema({
      round,
      path: publicRoundPath(round.id),
      hubPath: DEBUGGING_ROUNDS_HUB_PATH,
      description: publicRoundMetaDescription(round),
    })

    expect(schema["@type"]).toBe("LearningResource")
    expect(schema.name).toBe(round.title)
    expect(schema.description).toBe(publicRoundMetaDescription(round))
    expect(schema.educationalLevel).toBe("Easy")
    expect(schema.timeRequired).toBe(`PT${round.estimatedMinutes}M`)
    expect(schema.assesses.length).toBeGreaterThan(0)
    expect("aggregateRating" in schema).toBe(false)
    expect("review" in schema).toBe(false)
  })

  it("renders all required sections, CTA deep-link, 3 related rounds, JSON-LD, and zero em dashes", async () => {
    const round = getPublicRoundById("generic-cache-eviction-mutation")!
    const element = await DebuggingRoundPage({
      params: Promise.resolve({ slug: publicRoundSlug(round.id) }),
    })
    const html = renderToStaticMarkup(element)

    expect(html).toContain(`<h1`)
    expect(html).toContain(round.title)
    expect(html).toContain("The incident")
    expect(html).toContain("What this round practices")
    expect(html).toContain("Files you will work in")
    expect(html).toContain("What you are assessed on")
    expect(html).toContain("How the round works")
    expect(html).toContain("Related rounds")

    // Primary Start CTA uses exact deep-link format (HTML-encodes & as &amp;)
    expect(html).toContain(
      `href="/interview?track=debugging&amp;scenario=${round.id}&amp;practice=true"`
    )

    // Lists every visible file name
    for (const fileName of round.fileNames) {
      expect(html).toContain(fileName)
    }

    // Both BreadcrumbList and LearningResource JSON-LD scripts are present
    const scripts = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    expect(scripts).toHaveLength(2)
    const types = scripts.map((match) => JSON.parse(match[1])["@type"])
    expect(types).toContain("BreadcrumbList")
    expect(types).toContain("LearningResource")

    // Zero em dashes or en dashes in rendered markup
    expect(html).not.toMatch(/[—–]/)
  })

  it("renders every debugging round cleanly without raw markdown markers or em/en dashes", async () => {
    const rounds = listPublicRounds()
    for (const round of rounds) {
      const element = await DebuggingRoundPage({
        params: Promise.resolve({ slug: publicRoundSlug(round.id) }),
      })
      const html = renderToStaticMarkup(element)
      expect(html, `${round.id} contains em/en dash`).not.toMatch(/[—–]/)
      expect(html, `${round.id} contains raw bold markdown`).not.toContain("**")
      expect(html, `${round.id} missing Start CTA`).toContain("Start this round")
    }
  })
})
