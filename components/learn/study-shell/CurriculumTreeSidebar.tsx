"use client"

import { useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import {
  BookOpen,
  Check,
  ChevronRight,
  Code2,
  Image as ImageIcon,
  LayoutGrid,
  PanelLeftClose,
  Search,
  SlidersHorizontal,
  Star,
  User,
  X,
} from "lucide-react"
import { Sparra } from "@/components/brand/Sparra"
import { ThemeToggle } from "@/components/ThemeToggle"
import { useAuth } from "@/lib/auth-context"
import { LEARN_HUB_PATH } from "@/lib/tutorials/lesson-routes"
import {
  isNavItemInTrack,
  resolveNavItemHref,
  type LearnNavGroup,
  type LearnNavItem,
  type LearnNavTree,
} from "@/lib/tutorials/learn-nav-types"
import { cn } from "@/lib/utils"

export interface CurriculumTreeSidebarProps {
  navTree: LearnNavTree
  activeItemId?: string
  isWorkspace?: boolean
  completed: ReadonlySet<string>
  saved: ReadonlySet<string>
  savedOnly: boolean
  onToggleSavedOnly: () => void
  onClearSavedOnly: () => void
  onOpenSearch: () => void
  trackId: string
  onSelectTrack: (next: string) => void
  onCollapse?: () => void
  onCloseDrawer?: () => void
  onNavigate?: () => void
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
 * Unified collapsible curriculum sidebar scoped strictly to the active course.
 *
 * Uses labeled controls throughout (no mystery-meat icon rail): a clear `All courses` button
 * back to the `/learn` course selector, labeled Search (`⌘K`), course-scoped Track & Saved
 * filters, native `<details>` accordions (preserving all `<a href>` links in SSR HTML),
 * and a compact account + theme footer.
 */
export function CurriculumTreeSidebar({
  navTree,
  activeItemId,
  isWorkspace = false,
  completed,
  saved,
  savedOnly,
  onToggleSavedOnly,
  onClearSavedOnly,
  onOpenSearch,
  trackId,
  onSelectTrack,
  onCollapse,
  onCloseDrawer,
  onNavigate,
}: CurriculumTreeSidebarProps) {
  const { user } = useAuth()
  const activeRef = useRef<HTMLAnchorElement | null>(null)
  const tracks = navTree.tracks
  const hasTracks = Boolean(tracks && tracks.length > 0)
  const activeTrack = useMemo(() => tracks?.find((t) => t.id === trackId), [tracks, trackId])

  const accountName =
    user?.user_metadata?.full_name?.trim() || user?.email?.split("@")[0]?.trim() || null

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
          return isNavItemInTrack(item, activeTrack)
        })
        return { ...group, items }
      })
      .filter((group) => group.items.length > 0)
  }, [navTree.groups, savedOnly, saved, activeTrack])

  const savedInCourse = useMemo(() => {
    let count = 0
    for (const group of navTree.groups) {
      for (const item of group.items) {
        if (saved.has(item.id)) count += 1
      }
    }
    return count
  }, [navTree.groups, saved])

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
      {/* Top Row: Brand home + labeled "All courses" Learn selector + Collapse */}
      <div className="border-border flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            href="/"
            aria-label="CodeSparring Home"
            title="CodeSparring Home"
            className="focus-visible:ring-accent/50 flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:outline-none"
          >
            <Sparra size={24} />
          </Link>
          <Link
            href={LEARN_HUB_PATH}
            onClick={onNavigate}
            className="border-border bg-card text-foreground hover:border-accent/50 hover:text-accent-strong focus-visible:ring-accent/50 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <LayoutGrid className="text-muted-foreground h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>All courses</span>
          </Link>
        </div>

        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            aria-label="Collapse curriculum sidebar"
            title="Collapse sidebar"
            className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <PanelLeftClose className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        )}
        {onCloseDrawer && (
          <button
            type="button"
            onClick={onCloseDrawer}
            aria-label="Close curriculum menu"
            className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Course Header: Active course + progress + labeled Search + Track/Saved filters */}
      <div className="border-border shrink-0 space-y-2.5 border-b px-3.5 py-3">
        <div className="flex items-center justify-between gap-2">
          <Link
            href={navTree.courseHref}
            onClick={onNavigate}
            className="text-foreground hover:text-accent-strong focus-visible:ring-accent/50 truncate rounded-sm text-sm font-semibold tracking-tight transition-colors focus-visible:ring-2 focus-visible:outline-none"
          >
            {navTree.courseLabel}
          </Link>
          <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
            {doneVisibleLessons}/{visibleLessons}
          </span>
        </div>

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

        {/* Labeled Search Trigger */}
        <button
          type="button"
          onClick={onOpenSearch}
          className="border-border bg-card text-muted-foreground hover:border-accent/40 hover:text-foreground focus-visible:ring-accent/50 flex w-full cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate">Search {navTree.courseLabel}...</span>
          <kbd className="border-border bg-muted/60 text-muted-foreground hidden shrink-0 rounded border px-1 py-0.5 font-mono text-[10px] leading-none sm:inline">
            ⌘K
          </kbd>
        </button>

        {/* Course-scoped filters: optional Track dropdown + labeled Saved toggle */}
        <div className="flex items-center gap-1.5">
          {hasTracks && tracks && (
            <label className="min-w-0 flex-1">
              <span className="sr-only">Filter {navTree.courseLabel} track</span>
              <select
                value={trackId}
                onChange={(e) => onSelectTrack(e.target.value)}
                aria-label={`Select ${navTree.courseLabel} track`}
                className="border-border bg-card text-foreground focus-visible:ring-accent/50 w-full cursor-pointer rounded-md border px-2 py-1.5 text-xs font-medium focus-visible:ring-2 focus-visible:outline-none"
              >
                {tracks.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.label}
                    {track.lessonIds ? ` (${track.lessonIds.length})` : ""}
                  </option>
                ))}
              </select>
            </label>
          )}

          <button
            type="button"
            onClick={onToggleSavedOnly}
            aria-pressed={savedOnly}
            className={cn(
              "focus-visible:ring-accent/50 inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
              !hasTracks && "w-full justify-center",
              savedOnly
                ? "border-warning/50 bg-warning/10 text-foreground"
                : "border-border bg-card text-muted-foreground hover:text-foreground"
            )}
          >
            <Star
              className={cn("h-3.5 w-3.5 shrink-0", savedOnly && "text-warning")}
              fill={savedOnly ? "currentColor" : "none"}
              aria-hidden="true"
            />
            <span>Saved{savedInCourse > 0 ? ` (${savedInCourse})` : ""}</span>
          </button>
        </div>
      </div>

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
              Show all lessons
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
                (hasTracks && trackId !== "full") ||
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
                      const href = resolveNavItemHref(item, isWorkspace, trackId, hasTracks)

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

      {/* Bottom Utility Footer: Account link + ThemeToggle */}
      <div className="border-border flex shrink-0 items-center justify-between gap-2 border-t px-3 py-2.5">
        <Link
          href={user ? "/dashboard" : "/login"}
          onClick={onNavigate}
          className="text-muted-foreground hover:bg-muted/60 hover:text-foreground focus-visible:ring-accent/50 flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
        >
          <span className="border-border bg-card text-foreground flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold">
            {accountName ? (
              accountName[0]!.toUpperCase()
            ) : (
              <User className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </span>
          <span className="truncate">{accountName ?? "Sign in"}</span>
        </Link>
        <ThemeToggle className="h-8 w-8 shrink-0" />
      </div>
    </div>
  )
}
