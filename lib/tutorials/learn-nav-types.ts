/**
 * Client-safe types and pure navigation helpers for the unified `/learn` 4-pane Study Shell.
 *
 * Kept strictly free of curriculum registry imports so client components can consume
 * `LearnNavTree` from `LearnNavProvider` without pulling megabytes of markdown into the browser.
 */
import { WORKSPACE_SEGMENT } from "./lesson-routes"
import type { CourseId, TutorialLevelId } from "./types"

/**
 * Content modality indicators shown quietly on the right of each sidebar lesson row.
 * The nav tree omits false flags to keep the per-page payload small, so read them as truthy.
 */
export interface LearnNavModalities {
  /** Lesson carries an interactive simulation widget or animated diagram. */
  hasSim?: boolean
  /** Lesson embeds one or more curated editorial illustration plates. */
  hasPlate?: boolean
  /** Lesson carries runnable code (Python/SQL exercises or code-along). */
  hasCode?: boolean
}

/**
 * One sidebar row. Every course page serializes the whole tree (System Design: ~270 rows), so
 * carry only what the sidebar, `⌘K` search, and track filter read. Derive anything else.
 */
export interface LearnNavItem {
  id: string
  title: string
  /** Set only on overview anchor guides (Fast Track, Cheat Sheet, Rubric); lessons omit it. */
  kind?: "guide"
  levelId: TutorialLevelId
  /** Searched by `⌘K` alongside the title and skills. */
  moduleTitle?: string
  /** Public canonical route (`/learn/{course}/{levelSlug}/{lessonId}` or guide path). */
  href: string
  skills: string[]
  modalities: LearnNavModalities
}

export interface LearnNavGroup {
  id: string
  title: string
  /** Whether this accordion group opens by default when no active item sits inside it. */
  defaultOpen?: boolean
  items: LearnNavItem[]
}

/** Optional course-supplied track filter (data-driven so any course can expose prep tracks). */
export interface LearnNavTrack {
  id: string
  label: string
  description: string
  estimatedHours: string
  /** Level ids emphasized by this track. Empty means all levels. */
  levelIds: readonly number[]
  /** Optional curated lesson allowlist for focused sprint tracks. */
  lessonIds?: readonly string[]
}

export interface LearnNavTree {
  courseId: CourseId
  courseLabel: string
  courseHref: string
  totalLessons: number
  groups: LearnNavGroup[]
  /** Optional curated track filters (e.g. Full Roadmap, Intern, FDE). */
  tracks?: LearnNavTrack[]
}

/** Shared href resolver for both the sidebar tree and `⌘K` command palette. */
export function resolveNavItemHref(
  item: LearnNavItem,
  isWorkspace: boolean,
  trackId: string,
  hasTracks: boolean
): string {
  // Same shape as `lessonWorkspacePath`; guides have no workspace.
  const base =
    isWorkspace && item.kind !== "guide" ? `${item.href}/${WORKSPACE_SEGMENT}` : item.href
  if (!hasTracks || !trackId || trackId === "full" || item.kind === "guide") {
    return base
  }
  const sep = base.includes("?") ? "&" : "?"
  return `${base}${sep}track=${encodeURIComponent(trackId)}`
}

/** Shared track membership predicate for `LearnNavItem`s (overview guides always remain visible). */
export function isNavItemInTrack(item: LearnNavItem, track: LearnNavTrack | undefined): boolean {
  if (!track || track.id === "full" || item.kind === "guide") return true
  if (track.lessonIds) return track.lessonIds.includes(item.id)
  if (track.levelIds.length === 0) return true
  return typeof item.levelId === "number" && track.levelIds.includes(item.levelId)
}
