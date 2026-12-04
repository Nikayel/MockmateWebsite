"use client"

import { type RefObject, useEffect, useState } from "react"
import { LEVEL_PREREQUISITES } from "@/lib/tutorials/system-design/tracks"

interface EdgePath {
  key: string
  fromId: number
  toId: number
  d: string
}

/**
 * Lightweight ResizeObserver-measured SVG overlay that draws subtle curved bezier dependency paths
 * between downward prerequisite levels on `/learn/system-design`. Illuminates upstream prerequisites
 * and downstream unlocks when a learner hovers or inspects any node.
 */
export function RoadmapDagConnectors({
  containerRef,
  focusLevelId,
  layoutSignature,
}: {
  containerRef: RefObject<HTMLDivElement | null>
  focusLevelId: number | null
  /** Changes when responsive filtering/track state changes so paths re-measure cleanly. */
  layoutSignature: string
}) {
  const [edges, setEdges] = useState<EdgePath[]>([])

  useEffect(() => {
    const container = containerRef.current
    if (!container) return

    const measure = () => {
      const wrapRect = container.getBoundingClientRect()
      if (wrapRect.width === 0) return

      const nodeRects = new Map<number, { cx: number; top: number; bottom: number }>()
      container.querySelectorAll<HTMLElement>("[data-level-node]").forEach((el) => {
        const id = Number(el.dataset.levelNode)
        if (Number.isNaN(id)) return
        const r = el.getBoundingClientRect()
        nodeRects.set(id, {
          cx: r.left - wrapRect.left + r.width / 2,
          top: r.top - wrapRect.top,
          bottom: r.bottom - wrapRect.top,
        })
      })

      const next: EdgePath[] = []
      for (const [targetKey, prereqs] of Object.entries(LEVEL_PREREQUISITES)) {
        const toId = Number(targetKey)
        const to = nodeRects.get(toId)
        if (!to) continue
        for (const fromId of prereqs) {
          const from = nodeRects.get(fromId)
          if (!from) continue
          // Only draw calm downward cross-tier connectors to avoid horizontal visual clutter.
          if (to.top - from.bottom < 16) continue
          const x1 = from.cx
          const y1 = from.bottom + 2
          const x2 = to.cx
          const y2 = to.top - 2
          const midY = y1 + (y2 - y1) * 0.5
          next.push({
            key: `${fromId}-${toId}`,
            fromId,
            toId,
            d: `M ${x1.toFixed(1)} ${y1.toFixed(1)} C ${x1.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${midY.toFixed(1)}, ${x2.toFixed(1)} ${y2.toFixed(1)}`,
          })
        }
      }
      setEdges(next)
    }

    const frame = requestAnimationFrame(measure)
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => measure()) : null
    observer?.observe(container)
    window.addEventListener("resize", measure)

    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener("resize", measure)
    }
  }, [containerRef, layoutSignature])

  if (edges.length === 0) return null

  return (
    <svg
      className="pointer-events-none absolute inset-0 hidden h-full w-full overflow-visible sm:block"
      aria-hidden="true"
    >
      {edges.map((edge) => {
        const highlighted =
          focusLevelId !== null && (edge.fromId === focusLevelId || edge.toId === focusLevelId)
        const dimmed = focusLevelId !== null && !highlighted
        return (
          <path
            key={edge.key}
            d={edge.d}
            fill="none"
            strokeLinecap="round"
            className={[
              "transition-[stroke,stroke-opacity,stroke-width] duration-200 motion-reduce:transition-none",
              highlighted ? "stroke-accent" : "stroke-foreground",
            ].join(" ")}
            strokeOpacity={highlighted ? 0.72 : dimmed ? 0.04 : 0.1}
            strokeWidth={highlighted ? 2 : 1.25}
          />
        )
      })}
    </svg>
  )
}
