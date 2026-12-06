// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest"
import { cleanup, render } from "@testing-library/react"
import { TopologyDiagram } from "../TopologyDiagram"
import { GroupByDiagram } from "../GroupByDiagram"
import {
  parseDiagramSpec,
  type TopologySpec,
  type GroupBySpec,
} from "@/lib/tutorials/diagrams/schema"
import { SYSTEM_DESIGN_LEVELS } from "@/lib/tutorials/system-design/curriculum"
import { extractCsDiagramSources } from "@/lib/tutorials/diagrams/extract"

afterEach(cleanup)

function parseTopology(json: unknown): TopologySpec {
  const parsed = parseDiagramSpec(JSON.stringify(json))
  if (!parsed.ok || parsed.spec.type !== "topology") {
    throw new Error(parsed.ok ? "expected topology" : parsed.error)
  }
  return parsed.spec
}

function parseGroupBy(json: unknown): GroupBySpec {
  const parsed = parseDiagramSpec(JSON.stringify(json))
  if (!parsed.ok || parsed.spec.type !== "group-by") {
    throw new Error(parsed.ok ? "expected group-by" : parsed.error)
  }
  return parsed.spec
}

describe("TopologyDiagram geometry & marker hygiene", () => {
  const groupedCycleSpec = parseTopology({
    type: "topology",
    title: "Grouped cycle with parallel edges",
    layout: "lr",
    reveal: "all",
    nodes: [
      { id: "client", label: "Client", kind: "client" },
      { id: "api", label: "API Service", kind: "service" },
      { id: "worker", label: "Worker", kind: "service" },
    ],
    edges: [
      { from: "client", to: "api", kind: "sync", label: "request" },
      { from: "client", to: "api", kind: "async", label: "webhook" },
      { from: "api", to: "worker", kind: "async", label: "enqueue" },
      { from: "worker", to: "api", kind: "feedback", label: "retry callback" },
    ],
    groups: [{ id: "vpc", label: "Private VPC", nodes: ["api", "worker"] }],
  })

  it("clips non-return arrowheads to target node borders and offsets parallel edges laterally", () => {
    const { container } = render(<TopologyDiagram spec={groupedCycleSpec} />)
    const svg = container.querySelector("svg")!
    expect(svg.style.maxWidth).toBe("")

    const apiRect = container.querySelector('[data-node-id="api"] rect')!
    const apiLeft = Number(apiRect.getAttribute("x"))
    const apiWidth = Number(apiRect.getAttribute("width"))
    const apiCenterX = apiLeft + apiWidth / 2

    const edge0Path = container.querySelector('[data-edge-index="0"] path')!.getAttribute("d")!
    const edge1Path = container.querySelector('[data-edge-index="1"] path')!.getAttribute("d")!

    // Parse "M x1 y1 L x2 y2" endpoints for both parallel client -> api edges.
    const m0 = edge0Path.match(/^M ([\d.-]+) ([\d.-]+) L ([\d.-]+) ([\d.-]+)$/)
    const m1 = edge1Path.match(/^M ([\d.-]+) ([\d.-]+) L ([\d.-]+) ([\d.-]+)$/)
    expect(m0).not.toBeNull()
    expect(m1).not.toBeNull()

    const endX0 = Number(m0![3])
    const endY0 = Number(m0![4])
    const endY1 = Number(m1![4])

    // Target arrowhead lands at api's left border (not buried at api's center!).
    expect(endX0).toBeLessThan(apiCenterX - 20)
    expect(Math.abs(endX0 - (apiLeft - 2))).toBeLessThan(1.5)

    // Parallel edges are offset vertically from one another (~12px apart).
    expect(Math.abs(endY1 - endY0)).toBeGreaterThanOrEqual(10)
  })

  it("keeps swimlane groups and return arcs strictly inside the SVG viewBox across lr, tb, and the full corpus", () => {
    const tbSpec = parseTopology({ ...groupedCycleSpec, layout: "tb" })
    const corpusSpecs: TopologySpec[] = [groupedCycleSpec, tbSpec]
    for (const level of SYSTEM_DESIGN_LEVELS) {
      for (const mod of level.modules) {
        for (const lesson of mod.lessons) {
          for (const source of extractCsDiagramSources(lesson.teach.markdown)) {
            const parsed = parseDiagramSpec(source)
            if (parsed.ok && parsed.spec.type === "topology") {
              if (
                (parsed.spec.groups?.length ?? 0) > 0 ||
                parsed.spec.edges.some((e) => e.kind === "feedback")
              ) {
                corpusSpecs.push(parsed.spec)
              }
            }
          }
        }
      }
    }

    for (const spec of corpusSpecs) {
      const { container, unmount } = render(<TopologyDiagram spec={spec} />)
      const svg = container.querySelector("div.overflow-x-auto > svg")!
      const [, , W, H] = svg.getAttribute("viewBox")!.split(" ").map(Number)

      // Every group container rect stays strictly within 0..W and 0..H.
      const groupRects = svg.querySelectorAll('g > rect[stroke-dasharray="4 4"]')
      for (const rectEl of groupRects) {
        const x = Number(rectEl.getAttribute("x"))
        const y = Number(rectEl.getAttribute("y"))
        const w = Number(rectEl.getAttribute("width"))
        const h = Number(rectEl.getAttribute("height"))
        expect(x).toBeGreaterThanOrEqual(0)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(x + w).toBeLessThanOrEqual(W)
        expect(y + h).toBeLessThanOrEqual(H)
      }

      // Every cubic Bezier return arc's midpoint stays inside 0..W and 0..H.
      const paths = svg.querySelectorAll("[data-edge-index] path")
      for (const p of paths) {
        const d = p.getAttribute("d") ?? ""
        const bez = d.match(
          /^M ([\d.-]+) ([\d.-]+) C ([\d.-]+) ([\d.-]+), ([\d.-]+) ([\d.-]+), ([\d.-]+) ([\d.-]+)$/
        )
        if (!bez) continue
        const [, x1, y1, cx1, cy1, cx2, cy2, x2, y2] = bez.map(Number)
        const midX = 0.125 * x1 + 0.375 * cx1 + 0.375 * cx2 + 0.125 * x2
        const midY = 0.125 * y1 + 0.375 * cy1 + 0.375 * cy2 + 0.125 * y2
        expect(midX).toBeGreaterThan(0)
        expect(midX).toBeLessThan(W)
        expect(midY).toBeGreaterThan(0)
        expect(midY).toBeLessThan(H)
      }

      unmount()
    }
  })

  it("emits unique marker IDs when multiple topologies render together", () => {
    const { container } = render(
      <div>
        <TopologyDiagram spec={groupedCycleSpec} />
        <TopologyDiagram spec={groupedCycleSpec} />
      </div>
    )
    const markers = [...container.querySelectorAll("defs marker")]
    expect(markers).toHaveLength(2)
    const ids = markers.map((m) => m.getAttribute("id"))
    expect(ids[0]).toBeTruthy()
    expect(ids[1]).toBeTruthy()
    expect(ids[0]).not.toBe(ids[1])
  })
})

describe("GroupByDiagram unaggregated value separator", () => {
  it("joins values with commas for AVG and plus signs for SUM", () => {
    const avgSpec = parseGroupBy({
      type: "group-by",
      agg: "AVG",
      by: "dept",
      rows: [
        { group: "Eng", value: 100 },
        { group: "Eng", value: 50 },
      ],
    })
    const { container: avgContainer, unmount } = render(<GroupByDiagram spec={avgSpec} />)
    expect(avgContainer.textContent).toContain("100, 50")
    expect(avgContainer.textContent).not.toContain("100 + 50")
    unmount()

    const sumSpec = parseGroupBy({
      type: "group-by",
      agg: "SUM",
      by: "dept",
      rows: [
        { group: "Eng", value: 100 },
        { group: "Eng", value: 50 },
      ],
    })
    const { container: sumContainer } = render(<GroupByDiagram spec={sumSpec} />)
    expect(sumContainer.textContent).toContain("100 + 50")
  })
})
