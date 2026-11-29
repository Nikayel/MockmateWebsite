/**
 * The homepage demo used to be a drawn case-lab round: a ticket, a Copilot panel, and a chat that
 * no live round has (UX audit, 2026-11-29). It is now a tour of real captures of a debugging
 * round. This pins that: the tour's steps render, the invented ticket and Copilot do not, and the
 * closing link opens the debugging track the tour showed.
 */
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"
import { DEBUGGING_TOUR_STEPS } from "@/lib/landing/product-tour"

vi.mock("@/lib/motion", () => ({
  ScrollReveal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

import { RelevanceGapSection } from "../../relevance-gap-section"

describe("homepage product tour section", () => {
  const html = renderToStaticMarkup(<RelevanceGapSection />)

  it("renders every step of the real round", () => {
    for (const step of DEBUGGING_TOUR_STEPS)
      expect(html).toContain(step.title.replace("'", "&#x27;"))
    expect(html).toContain("workspace-light.jpg")
  })

  it("no longer shows the invented ticket and Copilot demo", () => {
    expect(html).not.toMatch(/TICKET-\d+/)
    expect(html).not.toContain("Copilot")
    expect(html).not.toContain("Apply patch")
  })

  it("sends the closing link to the debugging track", () => {
    expect(html).toContain('href="/interview?track=debugging"')
    expect(html).toContain("Try this round free")
  })
})
