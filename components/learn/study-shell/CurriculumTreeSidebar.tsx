"use client"

import { useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import {
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Image as ImageIcon,
  PanelLeftClose,
  SlidersHorizontal,
  Star,
} from "lucide-react"
import type { LearnNavGroup, LearnNavItem, LearnNavTree } from "@/lib/tutorials/learn-nav-types"
import {
  SYSTEM_DESIGN_TRACKS,
  appendTrackParam,
  getSystemDesignTrack,
  isLessonInTrack,
  type SystemDesignTrackId,
} from "@/lib/tutorials/system-design/tracks"
import { cn } from "@/lib/utils"

export interface CurriculumTreeSidebarProps {
  navTree: LearnNavTree
  activeItemId?: string
  isWorkspace?: boolean
  completed: ReadonlySet<string>
  saved: ReadonlySet<string>
  savedOnly: boolean
  onClearSavedOnly: () => void
  trackId: SystemDesignTrackId
  onSelectTrack: (next: SystemDesignTrackId) => void
  onCollapse?: () => void
  onNavigate?: () => void
}

function resolveHref(
  item: LearnNavItem,
  isWorkspace: boolean,
  courseId: LearnNavTree["courseId"],
  trackId: SystemDesignTrackId
): string {
  const base = isWorkspace && item.workspaceHref ? item.workspaceHref : item.href
  if (courseId === "system-design" && item.kind !== "guide") {
    return appendTrackParam(base, trackId)
  }
  return base
}

function ModalityGlyph({ item }: { item: LearnNavItem }) {
  if (item.kind === "guide") {
    return (
      <span title="Overview guide" className="text-muted-foreground shrink-0">
        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    )
  }
  if (item.modalities.hasSim) {
    return (
      <span title="Interactive simulator" className="text-muted-foreground shrink-0">
        <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    )
  }
  if (item.modalities.hasPlate) {
    return (
      <span title="Editorial architecture plate" className="text-muted-foreground shrink-0">
        <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    )
  }
  if (item.modalities.hasCode) {
    return (
      <span title="Runnable code exercises" className="text-muted-foreground shrink-0">
        <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
      </span>
    )
  }
  return null
}

/**
 * Collapsible left curriculum accordion tree.
 *
 * Uses native `<details>` / `<summary>` elements so every lesson `<a href>` remains in SSR HTML
 * even inside collapsed sections, preserving crawler reach while giving learners instant
 * track filtering, completion checkmarks, bookmark stars, and modality cues.
 */
export function CurriculumTreeSidebar({
  navTree,
  activeItemId,
  isWorkspace = false,
  completed,
  saved,
  savedOnly,
  onClearSavedOnly,
  trackId,
  onSelectTrack,
  onCollapse,
  onNavigate,
}: CurriculumTreeSidebarProps) {
  const activeRef = useRef<HTMLAnchorElement | null>(null)
  const isSystemDesign = navTree.courseId === "system-design"
  const activeTrack = useMemo(() => getSystemDesignTrack(trackId), [trackId])

  useEffect(() => {
    if (typeof activeRef.current?.scrollIntoView === "function") {
      activeRef.current.scrollIntoView({ block: "nearest", behavior: "instant" })
    }
  }, [activeItemId])

  const filteredGroups = useMemo<LearnNavGroup[]>(() => {
    return navTree.groups
      .map((group) => {
        const items = group.items.filter((item) => {
          if (savedOnly && !saved.has(item.id)) return false
          if (isSystemDesign && trackId !== "full") {
            if (item.kind === "guide") return true
            const lvl = typeof item.levelId === "number" ? item.levelId : -1
            return isLessonInTrack(item.id, lvl, activeTrack)
          }
          return true
        })
        return { ...group, items }
      })
      .filter((group) => group.items.length > 0)
  }, [navTree.groups, savedOnly, saved, isSystemDesign, trackId, activeTrack])

  const { visibleLessons, doneVisibleLessons } = useMemo(() => {
    let total = 0
    let done = 0
    for (const group of filteredGroups) {
      for (const item of group.items) {
        if (item.kind === "guide") continue
        total += 1
        if (completed.has(item.id)) done += 1
      }
    }
    return { visibleLessons: total, doneVisibleLessons: done }
  }, [filteredGroups, completed])

  const progressPct =
    visibleLessons > 0 ? Math.round((doneVisibleLessons / visibleLessons) * 100) : 0

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Header: Course link + progress meter + Track selector */}
      <div className="border-border shrink-0 space-y-2.5 border-b px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <Link
            href={navTree.courseHref}
            onClick={onNavigate}
            className="text-foreground hover:text-accent-strong focus-visible:ring-accent/50 truncate rounded-sm text-sm font-semibold tracking-tight transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            {navTree.courseLabel}
          </Link>
          <div className="flex items-center gap-1.5">
            <span className="text-muted-foreground font-mono text-xs tabular-nums">
              {doneVisibleLessons}/{visibleLessons}
            </span>
            {onCollapse && (
              <button
                type="button"
                onClick={onCollapse}
                aria-label="Collapse curriculum sidebar"
                title="Collapse sidebar"
                className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-7 w-7 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
              >
                <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {isSystemDesign && (
          <label className="block">
            <span className="sr-only">Filter System Design track</span>
            <select
              value={trackId}
              onChange={(e) => onSelectTrack(e.target.value as SystemDesignTrackId)}
              aria-label="Select System Design track"
              className="border-border bg-card text-foreground focus-visible:ring-accent/50 w-full cursor-pointer rounded-md border px-2.5 py-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:outline-none"
            >
              {SYSTEM_DESIGN_TRACKS.map((track) => (
                <option key={track.id} value={track.id}>
                  {track.label}
                  {track.lessonIds ? ` (${track.lessonIds.length})` : ""}
                </option>
              ))}
            </select>
          </label>
        )}

        <div
          className="bg-border/70 h-1 w-full overflow-hidden rounded-full"
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${navTree.courseLabel} completion`}
        >
          <div
            className="bg-accent h-full transition-all duration-300 motion-reduce:transition-none"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {savedOnly && (
        <div className="border-border bg-warning/10 flex shrink-0 items-center justify-between border-b px-3.5 py-2 text-xs">
          <span className="text-foreground font-medium">Saved items ({saved.size})</span>
          <button
            type="button"
            onClick={onClearSavedOnly}
            className="text-accent-strong cursor-pointer font-medium hover:underline"
          >
            Show all
          </button>
        </div>
      )}

      {/* Scrollable Curriculum Accordions */}
      <nav
        aria-label={`${navTree.courseLabel} curriculum`}
        className="flex-1 overflow-y-auto px-2 py-2.5"
      >
        {filteredGroups.length === 0 ? (
          <div className="px-2.5 py-6 text-center text-xs">
            <p className="text-muted-foreground">No saved lessons in this course yet.</p>
            <button
              type="button"
              onClick={onClearSavedOnly}
              className="text-accent-strong mt-2 cursor-pointer font-medium hover:underline"
            >
              View full curriculum
            </button>
          </div>
        ) : (
          <div className="space-y-1">
            {filteredGroups.map((group) => {
              const containsActive = activeItemId
                ? group.items.some((item) => item.id === activeItemId)
                : false
              const shouldOpen =
                containsActive ||
                savedOnly ||
                (isSystemDesign && trackId !== "full") ||
                Boolean(group.defaultOpen)

              return (
                <details
                  key={`${group.id}-${trackId}-${savedOnly ? "s" : "a"}`}
                  open={shouldOpen}
                  className="group/section"
                >
                  <summary className="text-foreground hover:bg-muted/50 focus-visible:ring-accent/50 flex cursor-pointer list-none items-center justify-between gap-2 rounded-md px-2 py-1.5 text-xs font-semibold transition-colors select-none marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    <span className="truncate">{group.title}</span>
                    <ChevronRight
                      className="text-muted-foreground h-3.5 w-3.5 shrink-0 transition-transform group-open/section:rotate-90 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                  </summary>

                  <ul className="mt-0.5 space-y-0.5 pb-1.5 pl-0.5">
                    {group.items.map((item) => {
                      const isActive = item.id === activeItemId
                      const isDone = completed.has(item.id)
                      const isBookmarked = saved.has(item.id)
                      const href = resolveHref(item, isWorkspace, navTree.courseId, trackId)

                      return (
                        <li key={item.id}>
                          <Link
                            ref={isActive ? activeRef : undefined}
                            href={href}
                            prefetch={false}
                            onClick={onNavigate}
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                              "focus-visible:ring-accent/50 flex items-center gap-2 rounded-md px-2 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none",
                              isActive
                                ? "bg-accent/12 text-accent-strong font-semibold"
                                : "text-foreground hover:bg-muted/50"
                            )}
                          >
                            <span
                              className={cn(
                                "flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border transition-colors",
                                isDone
                                  ? "border-success bg-success text-success-foreground"
                                  : isActive
                                    ? "border-accent-strong"
                                    : "border-border"
                              )}
                              aria-hidden="true"
                            >
                              {isDone && <Check className="h-2.5 w-2.5" strokeWidth={3} />}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{item.title}</span>
                            {isBookmarked && (
                              <Star
                                className="text-warning h-3 w-3 shrink-0"
                                fill="currentColor"
                                aria-label="Saved"
                              />
                            )}
                            <ModalityGlyph item={item} />
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </details>
              )
            })}
          </div>
        )}
      </nav>
    </div>
  )
}
