import { describe, expect, it } from "vitest"
import { extractCsDiagramSources, extractCsWidgetSources } from "@/lib/tutorials/diagrams/extract"
import { parseDiagramSpec } from "@/lib/tutorials/diagrams/schema"
import { parseWidgetSpec } from "@/lib/tutorials/widgets/schema"
import { getSystemDesignOverviewGuide, listSystemDesignOverviewGuides } from "../overview-guides"

describe("System Design overview guides", () => {
  const guides = listSystemDesignOverviewGuides()

  it("publishes fast-track, cheat-sheet, and rubric guides", () => {
    expect(guides.map((g) => g.slug)).toEqual(["fast-track", "cheat-sheet", "rubric"])
    expect(getSystemDesignOverviewGuide("fast-track")?.sprints?.length).toBeGreaterThanOrEqual(3)
    expect(getSystemDesignOverviewGuide("unknown-slug")).toBeUndefined()
  })

  it("validates every embedded csdiagram and cswidget block inside overview guides", () => {
    let diagramCount = 0
    let widgetCount = 0
    for (const guide of guides) {
      for (const src of extractCsDiagramSources(guide.markdown)) {
        const parsed = parseDiagramSpec(src)
        expect(parsed.ok, `${guide.slug} diagram failed`).toBe(true)
        diagramCount += 1
      }
      for (const src of extractCsWidgetSources(guide.markdown)) {
        const parsed = parseWidgetSpec(src)
        expect(parsed.ok, `${guide.slug} widget failed`).toBe(true)
        widgetCount += 1
      }
    }
    expect(diagramCount).toBeGreaterThanOrEqual(4)
    expect(widgetCount).toBeGreaterThanOrEqual(1)
  })
})
