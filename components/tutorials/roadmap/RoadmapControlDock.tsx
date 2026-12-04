"use client"

import { motion, useReducedMotion } from "framer-motion"
import { LayoutGrid, ListChecks, Search } from "lucide-react"
import {
  SYSTEM_DESIGN_TRACKS,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"

export type RoadmapStatusFilter = "all" | "todo" | "done"
export type RoadmapViewMode = "map" | "list"

const STATUS_OPTIONS: ReadonlyArray<{ id: RoadmapStatusFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "todo", label: "To do" },
  { id: "done", label: "Done" },
]

/**
 * Single sticky frosted control dock for `/learn/system-design`.
 * Consolidates the Apple-style segmented track picker, Spotlight `⌘K` search pill,
 * completion status filter, and Map/List toggle into one quiet 52px surface.
 */
export function RoadmapControlDock({
  trackId,
  onSelectTrack,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
  onOpenCommandPalette,
  lessonCount,
}: {
  trackId: SystemDesignTrackId
  onSelectTrack: (id: SystemDesignTrackId) => void
  statusFilter: RoadmapStatusFilter
  onStatusFilterChange: (next: RoadmapStatusFilter) => void
  viewMode: RoadmapViewMode
  onViewModeChange: (next: RoadmapViewMode) => void
  onOpenCommandPalette: () => void
  lessonCount: number
}) {
  const prefersReducedMotion = useReducedMotion()

  return (
    <div className="border-border bg-background/85 sticky top-16 z-20 rounded-2xl border px-2.5 py-2 shadow-xs backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Segmented Track Picker with horizontal scroll snap on compact screens */}
        <div
          className="bg-muted/60 flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="System Design learning tracks"
        >
          {SYSTEM_DESIGN_TRACKS.map((candidate) => {
            const selected = candidate.id === trackId
            return (
              <button
                key={candidate.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelectTrack(candidate.id)}
                className={[
                  "focus-visible:ring-accent/50 relative inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none",
                  selected ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                ].join(" ")}
              >
                {selected && (
                  <motion.span
                    layoutId="sd-track-active-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 460, damping: 36 }
                    }
                    className="border-border/80 bg-card absolute inset-0 rounded-lg border shadow-xs"
                    aria-hidden="true"
                  />
                )}
                <span className="relative z-10">{candidate.shortLabel}</span>
                {candidate.badge && !selected && (
                  <span className="bg-accent/15 text-accent-strong relative z-10 rounded-full px-1.5 py-0.5 text-xs leading-none font-semibold">
                    {candidate.badge}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Right utilities: ⌘K Spotlight trigger, status filter, and Map/List toggle */}
        <div className="flex flex-wrap items-center gap-2">
          {lessonCount > 0 && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label={`Search ${lessonCount} System Design lessons`}
              className="border-border bg-card text-muted-foreground hover:border-accent/50 hover:text-foreground focus-visible:ring-accent/50 inline-flex h-8 items-center gap-2 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline">Search</span>
              <kbd className="border-border bg-muted/60 text-foreground rounded border px-1.5 py-0.5 font-mono text-xs leading-none">
                ⌘K
              </kbd>
            </button>
          )}

          <div
            className="border-border bg-card inline-flex h-8 items-center rounded-lg border p-0.5"
            role="group"
            aria-label="Filter levels by completion status"
          >
            {STATUS_OPTIONS.map((opt) => {
              const active = statusFilter === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onStatusFilterChange(opt.id)}
                  aria-pressed={active}
                  className={[
                    "focus-visible:ring-accent/50 inline-flex h-7 items-center rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    active
                      ? "bg-accent/10 text-accent-strong"
                      : "text-muted-foreground hover:text-foreground",
                  ].join(" ")}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          <div
            className="border-border bg-card inline-flex h-8 items-center rounded-lg border p-0.5"
            role="group"
            aria-label="Roadmap layout view"
          >
            <button
              type="button"
              onClick={() => onViewModeChange("map")}
              aria-pressed={viewMode === "map"}
              className={[
                "focus-visible:ring-accent/50 inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
                viewMode === "map"
                  ? "bg-muted text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Map</span>
            </button>
            <button
              type="button"
              onClick={() => onViewModeChange("list")}
              aria-pressed={viewMode === "list"}
              className={[
                "focus-visible:ring-accent/50 inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
                viewMode === "list"
                  ? "bg-muted text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              <ListChecks className="h-3.5 w-3.5" aria-hidden="true" />
              <span>List</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
