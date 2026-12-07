/**
 * The signed-out nav is how a first-time visitor finds the product. The UX audit of 2026-11-29
 * found it linked to Labs (every lab locked as Coming soon) and Careers, but not to the DSA and
 * Debugging rounds, which only Start free reached. This pins the fix: the working rounds get a
 * nav link, and the locked catalog and the hiring page stay in the footer.
 */
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("next/navigation", () => ({
  usePathname: () => "/pricing",
  useSearchParams: () => new URLSearchParams(),
}))

import { Header } from "../header"

describe("signed-out header nav", () => {
  const html = renderToStaticMarkup(<Header />)

  it("gives Debugging and DSA their own tabs, Debugging first, with no chooser in between", () => {
    const debugging = html.indexOf('href="/interview?track=debugging"')
    const dsa = html.indexOf('href="/interview?track=dsa"')
    expect(debugging).toBeGreaterThan(-1)
    expect(dsa).toBeGreaterThan(debugging)
    expect(html).toContain(">Debugging<")
    expect(html).toContain(">DSA<")
    expect(html).not.toContain(">Interview<")
  })

  it("does not send visitors to the locked Labs chooser", () => {
    expect(html).not.toContain('href="/labs/choose"')
  })

  it("keeps Careers out of the primary nav", () => {
    expect(html).not.toContain('href="/careers"')
    expect(html).not.toContain("Join us")
  })
})
