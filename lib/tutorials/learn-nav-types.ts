/**
 * Client-safe types and pure navigation helpers for the unified `/learn` 4-pane Study Shell.
 *
 * Kept strictly free of curriculum registry imports so client components can consume
 * `LearnNavTree` from `LearnNavProvider` without pulling megabytes of markdown into the browser.
 */
import type { CourseId, TutorialLevelId } from "./types"

/** Content modality indicators shown quietly on the right of each sidebar lesson row. */
export interface LearnNavModalities {
  /** Lesson carries an interactive simulation widget or animated diagram. */
  hasSim: boolean
  /** Lesson embeds one or more curated editorial illustration plates. */
  hasPlate: boolean
  /** Lesson carries runnable code (Python/SQL exercises or code-along). */
  hasCode: boolean
}

export interface LearnNavItem {
  id: string
  title: string
  /** Optional kind: `"guide"` for overview anchor pages (Fast Track, Cheat Sheet, Rubric). */
  kind?: "lesson" | "guide"
  levelId: TutorialLevelId
  levelSlug: string
  moduleId?: string
  moduleTitle?: string
  /** Public canonical route (`/learn/{course}/{levelSlug}/{lessonId}` or guide path). */
  href: string
  /** Authenticated practice workspace route (absent on overview guides). */
  workspaceHref?: string
  estimatedMinutes: number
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
  const base = isWorkspace && item.workspaceHref ? item.workspaceHref : item.href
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
