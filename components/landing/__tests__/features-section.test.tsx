/**
 * The formats section used to be an orbit diagram with unreadable labels, then a tab list of six
 * formats, two of which are not interview rounds (UX audit, 2026-11-29). It now lists the real
 * tracks and courses with their real counts. This pins the content a crawler and a visitor see.
 */
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { PRODUCT_FORMATS } from "@/lib/landing/format-showcase"
import { FeaturesSection } from "../../features-section"

describe("homepage formats section", () => {
  const html = renderToStaticMarkup(<FeaturesSection />)

  it("lists every track and course with its count", () => {
    for (const f of PRODUCT_FORMATS) {
      expect(html).toContain(f.title.replace("&", "&amp;"))
      expect(html).toContain(`${f.count} ${f.unit}`)
    }
  })

  it("shows a real capture and links to the selected track", () => {
    expect(html).toContain(`${PRODUCT_FORMATS[0].shot}-light.jpg`)
    expect(html).toContain(`href="${PRODUCT_FORMATS[0].href}"`)
  })

  it("no longer describes formats the product does not have", () => {
    expect(html).not.toContain("Real-World Rounds")
    expect(html).not.toContain("One feedback loop")
  })
})
