/**
 * /rounds showed a scripted Two Sum replay and a drawn two-panel mockup with a case lab, which is
 * not open (UX audit, 2026-11-29). It now shows the real-round tour. This pins that.
 */
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/components/header", () => ({ Header: () => null }))
vi.mock("@/components/footer", () => ({ Footer: () => null }))
vi.mock("@/components/three/DynamicThreeOrb", () => ({ DynamicThreeOrb: () => null }))

import { RoundsPageClient } from "../RoundsPageClient"

describe("/rounds", () => {
  const html = renderToStaticMarkup(<RoundsPageClient />)

  it("shows the real-round tour and links to the debugging track", () => {
    expect(html).toContain("workspace-light.jpg")
    expect(html).toContain('href="/interview?track=debugging"')
  })

  it("no longer shows the scripted replay or the case-lab mockup", () => {
    expect(html).not.toContain("Watch a session")
    expect(html).not.toContain("you are here")
  })
})
