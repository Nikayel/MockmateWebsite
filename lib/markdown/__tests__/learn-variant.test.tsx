import { describe, it, expect } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import ReactMarkdown from "react-markdown"
import {
  preprocessAsciiArt,
  markdownComponents,
  learnMarkdownComponents,
  renderInlineCode,
  lessonRemarkPlugins,
} from "@/lib/markdown"

function renderWith(content: string, components: typeof markdownComponents): string {
  return renderToStaticMarkup(
    createElement(
      ReactMarkdown,
      { remarkPlugins: lessonRemarkPlugins as never, components },
      preprocessAsciiArt(content)
    )
  )
}

const SAMPLE = [
  "## Cache Stampede",
  "",
  "A **hot key** expires under load.",
  "",
  "> Watch the tail latency.",
  "",
  "![Cache diagram](/images/learn/system-design/caching-sharding-scale.jpg)",
  "",
  "See [docs](https://example.com) for details.",
].join("\n")

describe("markdownComponents vs learnMarkdownComponents isolation", () => {
  it("keeps default app markdown compact and free of Learn-only figure/editorial chrome", () => {
    const html = renderWith(SAMPLE, markdownComponents)
    expect(html).toContain('<p class="mb-2 last:mb-0">')
    expect(html).toContain('<h2 class="text-foreground mb-2 text-base font-semibold">')
    expect(html).not.toContain('id="cache-stampede"')
    expect(html).not.toContain("<figure")
    expect(html).not.toContain("bg-[#FAF7F2]")
    expect(html).toContain("border-blue-500/50")
    expect(html).toContain("text-blue-600")
  })

  it("applies Learn heading anchors, warm-clay accents, and framed editorial figures only in learnMarkdownComponents", () => {
    const html = renderWith(SAMPLE, learnMarkdownComponents)
    expect(html).toContain('<p class="mb-3.5 leading-7 last:mb-0">')
    expect(html).toContain('id="cache-stampede"')
    expect(html).toContain("scroll-mt-24")
    expect(html).toContain("<figure")
    expect(html).not.toMatch(/<p[^>]*>\s*<figure/)
    expect(html).toContain("<figcaption")
    expect(html).toContain("FIG.")
    expect(html).toContain("Cache diagram")
    expect(html).toContain("max-h-[380px]")
    expect(html).toContain("dark:bg-[#E2DCD0]")
    expect(html).toContain('aria-label="Inspect full-size diagram"')
    expect(html).not.toContain("mix-blend-multiply")
    expect(html).toContain("border-accent/50")
    expect(html).toContain("text-accent-strong")
  })

  it("renders inline backticks cleanly via renderInlineCode without raw backtick leaks", () => {
    const html = renderToStaticMarkup(
      createElement("span", null, renderInlineCode("Bind `merchant_id|token_id` as AAD."))
    )
    expect(html).toContain("<code")
    expect(html).toContain("merchant_id|token_id")
    expect(html).not.toContain("`")
  })
})
