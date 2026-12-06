"use client"

import { useId, useMemo } from "react"
import { DiagramFrame } from "./primitives/DiagramFrame"
import { StepControls } from "./primitives/StepControls"
import { useStepPlayer } from "./primitives/useStepPlayer"
import { layoutTopology, returnEdgeIndexes } from "@/lib/tutorials/diagrams/topology-layout"
import {
  buildTopologyDescription,
  buildTopologySummary,
} from "@/lib/tutorials/diagrams/topology-description"
import type { TopologySpec } from "@/lib/tutorials/diagrams/schema"

/**
 * Staged box-and-arrow topology. Components appear stage by stage, each stage carrying the
 * justification note that ties the new boxes to a requirement — the L0 dataflow discipline
 * made visible. Deterministic layered layout (no physics, 16-node schema cap); edges render
 * solid (sync), dashed (async), dotted (replication) or a curved return arc (feedback),
 * with the kind carried by the stroke pattern and never by color alone.
 *
 * Every node is in the server HTML (dimmed, never filtered, for later stages) and a
 * visually-hidden adjacency list exposes the graph structure to assistive tech.
 */

/** Warm-editorial categorical accents aligned to CodeSparring's house palette. */
const KIND_TINT: Record<TopologySpec["nodes"][number]["kind"], string> = {
  client: "#6C685F",
  lb: "#1D9E75",
  service: "#245A5E",
  db: "#BD6A39",
  cache: "#7E4E76",
  queue: "#B87D2A",
  cdn: "#3B6E8C",
  zone: "#8A847A",
  external: "#78716C",
}

/** Wrapped labels need a wider box than the old 116, and a per-line height to stack into. */
const NODE_MIN_W = 118
const NODE_MAX_W = 190
const CHAR_W = 5.6
const LINE_H = 11
const LABEL_PAD = 16
const NODE_PAD_Y = 26
const COL_GAP = 64
const ROW_GAP = 30
const PAD = 18
const GROUP_PAD = 12
const GROUP_HEADER_H = 14
const PARALLEL_OFFSET_STEP = 12

/**
 * Greedy word wrap to at most three lines.
 *
 * Three is the ceiling because a four-line box starts to dominate its neighbours and the
 * label has stopped being a label. Authors who need more prose than that have a caption.
 */
function wrapLabel(label: string, maxChars: number): string[] {
  const words = label.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let current = ""
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word
    if (candidate.length <= maxChars || !current) {
      current = candidate
    } else {
      lines.push(current)
      current = word
    }
  }
  if (current) lines.push(current)
  if (lines.length <= 3) return lines
  return [lines[0], lines[1], lines.slice(2).join(" ")]
}

interface NodeBox {
  lines: string[]
  width: number
  height: number
}

interface PlacedNode {
  cx: number
  cy: number
  w: number
  h: number
  lines: string[]
}

function measureNode(label: string): NodeBox {
  const maxChars = Math.floor((NODE_MAX_W - LABEL_PAD) / CHAR_W)
  const lines = wrapLabel(label, maxChars)
  const longest = Math.max(...lines.map((l) => l.length))
  const width = Math.min(NODE_MAX_W, Math.max(NODE_MIN_W, Math.ceil(longest * CHAR_W) + LABEL_PAD))
  return { lines, width, height: NODE_PAD_Y + lines.length * LINE_H }
}

/**
 * Intersect a ray leaving `(originX, originY)` along `(dirX, dirY)` with the axis-aligned
 * rectangle of `box` expanded by `pad` pixels on every side. Used to clip edges cleanly to
 * source and target box perimeters so arrowheads sit visibly on node borders.
 */
function clipRayToBox(
  originX: number,
  originY: number,
  dirX: number,
  dirY: number,
  box: PlacedNode,
  pad: number
): { x: number; y: number } {
  const left = box.cx - box.w / 2 - pad
  const right = box.cx + box.w / 2 + pad
  const top = box.cy - box.h / 2 - pad
  const bottom = box.cy + box.h / 2 + pad

  const tx =
    dirX > 1e-6
      ? (right - originX) / dirX
      : dirX < -1e-6
        ? (left - originX) / dirX
        : Number.POSITIVE_INFINITY
  const ty =
    dirY > 1e-6
      ? (bottom - originY) / dirY
      : dirY < -1e-6
        ? (top - originY) / dirY
        : Number.POSITIVE_INFINITY

  const t = Math.max(0, Math.min(tx, ty))
  if (!Number.isFinite(t)) return { x: originX, y: originY }
  return { x: originX + dirX * t, y: originY + dirY * t }
}

export function TopologyDiagram({ spec }: { spec: TopologySpec }) {
  const rawId = useId()
  const markerId = `topo-arrow-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`
  const staged = spec.reveal !== "all" && !!spec.stages
  const stages = useMemo(() => spec.stages ?? [], [spec.stages])
  const player = useStepPlayer(Math.max(1, stages.length))

  const positions = useMemo(() => layoutTopology(spec), [spec])
  const returns = useMemo(() => returnEdgeIndexes(spec), [spec])
  const boxes = useMemo(() => {
    const map = new Map<string, NodeBox>()
    for (const node of spec.nodes) map.set(node.id, measureNode(node.label))
    return map
  }, [spec])

  /**
   * Which stage each node belongs to. Under `reveal: "all"` every node is stage 0, so the
   * opacity below resolves to 1 everywhere and no controls render.
   */
  const stageOf = useMemo(() => {
    const map = new Map<string, number>()
    stages.forEach((stage, i) => {
      for (const id of stage.adds) map.set(id, i)
    })
    return map
  }, [stages])

  const horizontal = spec.layout !== "tb"
  const hasGroups = (spec.groups?.length ?? 0) > 0

  // Column and row extents drive the canvas. Reserve extra top/side margin whenever
  // swimlane groups are present so group borders and headers stay strictly inside 0..W / 0..H.
  const geometry = useMemo(() => {
    const padLeft = hasGroups ? PAD + GROUP_PAD : PAD
    const padRight = hasGroups ? PAD + GROUP_PAD : PAD
    const padTop = hasGroups ? PAD + GROUP_PAD + GROUP_HEADER_H : PAD
    const padBottom = hasGroups ? PAD + GROUP_PAD : PAD

    const alongStartPad = horizontal ? padLeft : padTop
    const alongEndPad = horizontal ? padRight : padBottom
    const acrossStartPad = horizontal ? padTop : padLeft
    const acrossEndPad = horizontal ? padBottom : padRight

    const colSize = new Map<number, number>()
    const rowSize = new Map<number, number>()
    for (const node of spec.nodes) {
      const p = positions.get(node.id) ?? { col: 0, row: 0 }
      const box = boxes.get(node.id)!
      const along = horizontal ? box.width : box.height
      const across = horizontal ? box.height : box.width
      colSize.set(p.col, Math.max(colSize.get(p.col) ?? 0, along))
      rowSize.set(p.row, Math.max(rowSize.get(p.row) ?? 0, across))
    }

    const colOffset = new Map<number, number>()
    let running = alongStartPad
    for (const col of [...colSize.keys()].sort((a, b) => a - b)) {
      colOffset.set(col, running)
      running += colSize.get(col)! + COL_GAP
    }
    const alongTotal = running - COL_GAP + alongEndPad

    const rowOffset = new Map<number, number>()
    let acrossRunning = acrossStartPad
    for (const row of [...rowSize.keys()].sort((a, b) => a - b)) {
      rowOffset.set(row, acrossRunning)
      acrossRunning += rowSize.get(row)! + ROW_GAP
    }
    const acrossTotal = acrossRunning - ROW_GAP + acrossEndPad

    const placed = new Map<string, PlacedNode>()
    for (const node of spec.nodes) {
      const p = positions.get(node.id) ?? { col: 0, row: 0 }
      const box = boxes.get(node.id)!
      const alongStart = colOffset.get(p.col) ?? alongStartPad
      const alongSpan = colSize.get(p.col) ?? 0
      const acrossStart = rowOffset.get(p.row) ?? acrossStartPad
      const acrossSpan = rowSize.get(p.row) ?? 0
      const alongCentre = alongStart + alongSpan / 2
      const acrossCentre = acrossStart + acrossSpan / 2
      placed.set(node.id, {
        cx: horizontal ? alongCentre : acrossCentre,
        cy: horizontal ? acrossCentre : alongCentre,
        w: box.width,
        h: box.height,
        lines: box.lines,
      })
    }

    let baseW = horizontal ? alongTotal : acrossTotal
    let baseH = horizontal ? acrossTotal : alongTotal

    // Reserve canvas space for return arcs and their labels so curves never clip outside viewBox.
    if (returns.size > 0) {
      spec.edges.forEach((edge, i) => {
        if (!returns.has(i)) return
        const a = placed.get(edge.from)
        const b = placed.get(edge.to)
        if (!a || !b) return
        const bow = horizontal ? Math.max(46, Math.abs(a.cx - b.cx) / 3) : 46
        if (horizontal) {
          const y1 = a.cy + a.h / 2
          const y2 = b.cy + b.h / 2 + 2
          const maxCurveY = Math.max(y1, y2) + bow * 0.75
          baseH = Math.max(baseH, Math.ceil(maxCurveY + 20))
        } else {
          const x1 = a.cx + a.w / 2
          const x2 = b.cx + b.w / 2 + 2
          const maxCurveX = Math.max(x1, x2) + bow * 0.75
          const labelHalfW = edge.label ? Math.ceil(edge.label.length * 2.8) + 8 : 0
          baseW = Math.max(baseW, Math.ceil(maxCurveX + Math.max(18, labelHalfW + 8)))
        }
      })
    }

    return { placed, W: Math.ceil(baseW), H: Math.ceil(baseH) }
  }, [spec, positions, boxes, horizontal, hasGroups, returns])

  // Group parallel/bidirectional non-return edges by unordered endpoint pair for lateral offsets.
  const parallelMeta = useMemo(() => {
    const groups = new Map<string, number[]>()
    spec.edges.forEach((edge, i) => {
      if (returns.has(i) || edge.from === edge.to) return
      const key = edge.from < edge.to ? `${edge.from}\0${edge.to}` : `${edge.to}\0${edge.from}`
      const list = groups.get(key)
      if (list) list.push(i)
      else groups.set(key, [i])
    })
    const meta = new Map<number, { offset: number; firstId: string; secondId: string }>()
    for (const [key, indexes] of groups) {
      if (indexes.length <= 1) continue
      const [firstId, secondId] = key.split("\0")
      indexes.forEach((edgeIdx, slot) => {
        const offset = (slot - (indexes.length - 1) / 2) * PARALLEL_OFFSET_STEP
        meta.set(edgeIdx, { offset, firstId, secondId })
      })
    }
    return meta
  }, [spec.edges, returns])

  const rect = (id: string) => geometry.placed.get(id)
  const { W, H } = geometry

  const stage = stages[player.index]
  const description = useMemo(() => buildTopologyDescription(spec), [spec])
  const summary = useMemo(() => buildTopologySummary(spec), [spec])

  /**
   * Opacity for a node or edge at the current step.
   * Full for anything already revealed, dimmed (never removed) for what is still to come.
   */
  const revealOpacity = (id: string): number => {
    if (!staged) return 1
    const at = stageOf.get(id)
    if (at === undefined) return 1
    return at <= player.index ? 1 : 0.16
  }

  const edgeOpacity = (from: string, to: string): number =>
    Math.min(revealOpacity(from), revealOpacity(to))

  return (
    <DiagramFrame
      label={spec.title ?? "Architecture"}
      controls={staged ? <StepControls player={player} /> : undefined}
      caption={spec.caption}
      containerProps={staged ? player.containerProps : undefined}
      groupLabel={
        staged
          ? `${spec.title ?? "architecture"} staged build, step-through`
          : (spec.title ?? "architecture diagram")
      }
    >
      <div className="overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: W, height: H }}
          className="shrink-0"
          // Hidden on purpose: the adjacency list below carries the same information in a
          // form a screen reader can navigate, which a flat label on a 2-D graph cannot.
          aria-hidden="true"
          focusable="false"
        >
          <defs>
            <marker
              id={markerId}
              viewBox="0 0 8 8"
              refX="7"
              refY="4"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 8 4 L 0 8 z" fill="currentColor" opacity="0.7" />
            </marker>
          </defs>

          {/* Swimlanes first, so every box and arrow draws on top of its container. */}
          {spec.groups?.map((group) => {
            const members = group.nodes.map(rect).filter((m): m is PlacedNode => m !== undefined)
            if (members.length === 0) return null
            const left = Math.min(...members.map((m) => m.cx - m.w / 2)) - GROUP_PAD
            const right = Math.max(...members.map((m) => m.cx + m.w / 2)) + GROUP_PAD
            const top = Math.min(...members.map((m) => m.cy - m.h / 2)) - GROUP_PAD - 12
            const bottom = Math.max(...members.map((m) => m.cy + m.h / 2)) + GROUP_PAD
            return (
              <g key={group.id} opacity={Math.max(...group.nodes.map(revealOpacity))}>
                <rect
                  x={left}
                  y={top}
                  width={right - left}
                  height={bottom - top}
                  rx={10}
                  fill="currentColor"
                  fillOpacity="0.03"
                  stroke="currentColor"
                  strokeOpacity="0.25"
                  strokeDasharray="4 4"
                  strokeWidth={1}
                />
                <text
                  x={left + 8}
                  y={top + 12}
                  className="fill-current text-[9px] font-semibold uppercase opacity-65"
                >
                  {group.label}
                </text>
              </g>
            )
          })}

          {spec.edges.map((edge, i) => {
            const a = rect(edge.from)
            const b = rect(edge.to)
            if (!a || !b) return null
            const dash =
              edge.kind === "async" ? "6 4" : edge.kind === "replication" ? "2 3" : undefined
            const isReturn = returns.has(i) || edge.from === edge.to

            let path: string
            let midX: number
            let midY: number

            if (isReturn) {
              const bow = horizontal ? Math.max(46, Math.abs(a.cx - b.cx) / 3) : 46
              if (horizontal) {
                const x1 = a.cx
                const y1 = a.cy + a.h / 2
                const x2 = b.cx
                const y2 = b.cy + b.h / 2 + 2
                path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${(y1 + bow).toFixed(1)}, ${x2.toFixed(1)} ${(y2 + bow).toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
                midX = (x1 + x2) / 2
                midY = (y1 + y2) / 2 + bow * 0.75
              } else {
                const x1 = a.cx + a.w / 2
                const y1 = a.cy
                const x2 = b.cx + b.w / 2 + 2
                const y2 = b.cy
                path = `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${(x1 + bow).toFixed(1)} ${y1.toFixed(1)}, ${(x2 + bow).toFixed(1)} ${y2.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`
                midX = (x1 + x2) / 2 + bow * 0.75
                midY = (y1 + y2) / 2
              }
            } else {
              const parallel = parallelMeta.get(i)
              let nx = 0
              let ny = 0
              let offset = 0
              if (parallel) {
                const p1 = rect(parallel.firstId) ?? a
                const p2 = rect(parallel.secondId) ?? b
                const cdx = p2.cx - p1.cx
                const cdy = p2.cy - p1.cy
                const clen = Math.hypot(cdx, cdy) || 1
                nx = -cdy / clen
                ny = cdx / clen
                const maxSafeOffset = Math.max(4, Math.min(a.w, a.h, b.w, b.h) / 2 - 6)
                offset = Math.max(-maxSafeOffset, Math.min(maxSafeOffset, parallel.offset))
              }

              const ax = a.cx + nx * offset
              const ay = a.cy + ny * offset
              const bx = b.cx + nx * offset
              const by = b.cy + ny * offset
              const dx = bx - ax
              const dy = by - ay
              const dist = Math.hypot(dx, dy) || 1
              const ux = dx / dist
              const uy = dy / dist

              const start = clipRayToBox(ax, ay, ux, uy, a, 0)
              const end = clipRayToBox(bx, by, -ux, -uy, b, 2)
              const startDist = Math.hypot(start.x - ax, start.y - ay)
              const endDist = Math.hypot(end.x - bx, end.y - by)
              const safeStart = startDist + endDist < dist ? start : { x: ax, y: ay }
              const safeEnd = startDist + endDist < dist ? end : { x: bx, y: by }

              path = `M ${safeStart.x.toFixed(1)} ${safeStart.y.toFixed(1)} L ${safeEnd.x.toFixed(1)} ${safeEnd.y.toFixed(1)}`
              const labelShift = offset === 0 ? 0 : Math.sign(offset) * 5
              midX = (safeStart.x + safeEnd.x) / 2 + nx * labelShift
              midY = (safeStart.y + safeEnd.y) / 2 + ny * labelShift - (offset === 0 ? 5 : 0)
            }

            const labelWidth = edge.label ? Math.ceil(edge.label.length * 5.1) + 8 : 0

            return (
              <g
                key={`${edge.from}-${edge.to}-${i}`}
                stroke="currentColor"
                strokeOpacity="0.55"
                opacity={edgeOpacity(edge.from, edge.to)}
                data-edge-kind={edge.kind}
                data-edge-index={i}
              >
                <path
                  d={path}
                  fill="none"
                  strokeWidth={1.5}
                  strokeDasharray={isReturn && !dash ? "5 3" : dash}
                  markerEnd={`url(#${markerId})`}
                />
                {edge.label && (
                  <g stroke="none">
                    <rect
                      x={midX - labelWidth / 2}
                      y={midY - 9}
                      width={labelWidth}
                      height={12}
                      rx={3}
                      fill="var(--card)"
                      fillOpacity="0.9"
                    />
                    <text
                      x={midX}
                      y={midY}
                      textAnchor="middle"
                      className="fill-current text-[9px] opacity-80"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            )
          })}

          {spec.nodes.map((node) => {
            const r = rect(node.id)
            if (!r) return null
            const tint = KIND_TINT[node.kind]
            const firstLineY = r.cy - (r.lines.length - 1) * (LINE_H / 2) - 3
            return (
              <g key={node.id} opacity={revealOpacity(node.id)} data-node-id={node.id}>
                <rect
                  x={r.cx - r.w / 2}
                  y={r.cy - r.h / 2}
                  width={r.w}
                  height={r.h}
                  rx={8}
                  fill={tint}
                  fillOpacity="0.1"
                  stroke={tint}
                  strokeOpacity="0.75"
                  strokeWidth={1.5}
                  strokeDasharray={
                    node.kind === "zone" || node.kind === "external" ? "5 4" : undefined
                  }
                />
                <text textAnchor="middle" className="fill-current text-[10px] font-semibold">
                  {r.lines.map((line, i) => (
                    <tspan key={i} x={r.cx} y={firstLineY + i * LINE_H}>
                      {line}
                    </tspan>
                  ))}
                </text>
                <text
                  x={r.cx}
                  y={r.cy + r.h / 2 - 7}
                  textAnchor="middle"
                  className="fill-current text-[8px] uppercase opacity-60"
                >
                  {node.kind}
                </text>
              </g>
            )
          })}
        </svg>
      </div>

      {/*
        The structure, for assistive technology. `sr-only` rather than `aria-label`: a
        screen reader navigates a list item by item, where a single label describing a
        dozen relationships can only be replayed from the start.
      */}
      <div className="sr-only">
        <p>{summary}</p>
        <ul>
          {description.split("\n").map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>
      </div>

      {/* The one live sentence per diagram: the current stage's justification. */}
      {staged && (
        <p aria-live="polite" className="text-muted-foreground mt-2 text-xs">
          {stage ? `Stage ${player.index + 1} of ${stages.length}: ${stage.note}` : ""}
        </p>
      )}
    </DiagramFrame>
  )
}
