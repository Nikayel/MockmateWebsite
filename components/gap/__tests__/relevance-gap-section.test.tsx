/**
 * The homepage's largest demo is a case-lab onsite round, and every case lab is Coming soon.
 * The UX audit of 2026-11-29 found the demo unlabeled and its "Try a free round" link sending
 * visitors to /interview, which has no case labs. This pins the fix: the demo says it is not open
 * yet, and the closing link goes to the debugging round, which a visitor can start today.
 */
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/lib/motion", () => ({
  ScrollReveal: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}))

import { RelevanceGapSection } from "../../relevance-gap-section"

describe("homepage case-lab demo", () => {
  const html = renderToStaticMarkup(<RelevanceGapSection />)

  it("labels the case lab as Coming soon", () => {
    expect(html).toContain("Coming soon")
  })

  it("sends the closing link to the debugging round", () => {
    expect(html).toContain('href="/interview?track=debugging"')
    expect(html).not.toContain("Try a free round<")
  })
})
