// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

vi.mock("@/lib/auth-context", () => ({
  useAuth: () => ({ user: null, initialized: true }),
}))
vi.mock("next-themes", () => ({
  useTheme: () => ({ resolvedTheme: "light", setTheme: vi.fn() }),
}))

import { getCourseNavTree } from "@/lib/tutorials/learn-nav"
import { CurriculumTreeSidebar } from "../CurriculumTreeSidebar"

/**
 * The sidebar renders every lesson in the course into every lesson page's HTML, so its weight is
 * paid ~270 times per System Design page, on every crawl and every cache miss. Rows used to cost
 * ~1.2 KB each (utility strings + one inline SVG per row), which made the sidebar half of each page.
 * Slim rows measure ~320 bytes, most of it the href and title.
 */
const MAX_BYTES_PER_ROW = 400

describe("CurriculumTreeSidebar weight", () => {
  it("keeps each lesson row under the per-row byte budget", () => {
    const navTree = getCourseNavTree("system-design")
    const rows = navTree.groups.reduce((n, g) => n + g.items.length, 0)
    const html = renderToStaticMarkup(
      <CurriculumTreeSidebar
        navTree={navTree}
        completed={new Set()}
        saved={new Set()}
        savedOnly={false}
        onToggleSavedOnly={() => {}}
        onClearSavedOnly={() => {}}
        onOpenSearch={() => {}}
        trackId="full"
        onSelectTrack={() => {}}
      />
    )
    const nav = html.slice(html.indexOf("<nav"), html.indexOf("</nav>"))

    expect(nav.match(/<li>/g)?.length).toBe(rows)
    expect(nav.length / rows).toBeLessThan(MAX_BYTES_PER_ROW)
  })
})
