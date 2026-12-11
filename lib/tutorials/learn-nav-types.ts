/**
 * Client-safe types for the unified `/learn` 4-pane Study Shell navigation tree.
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

export interface LearnNavTree {
  courseId: CourseId
  courseLabel: string
  courseHref: string
  totalLessons: number
  groups: LearnNavGroup[]
}
