"use client"

import type { ReactNode, RefObject } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { LearnStudyShell } from "@/components/learn/study-shell/LearnStudyShell"
import { LESSON_SECTION_ORDER } from "@/lib/stores/tutorial-store"
import {
  LEARN_COURSE_LABEL,
  LEARN_HUB_PATH,
  levelPath,
  trackPath,
} from "@/lib/tutorials/lesson-routes"
import type { LeanTutorialLevel } from "@/lib/tutorials/level-path"
import type { LessonHeading } from "@/lib/tutorials/teach-segments"
import type { CourseId, LessonSection, SectionStatus, TutorialLevelId } from "@/lib/tutorials/types"
import { SECTION_LABEL } from "./lessonPhases"

/**
 * Shared responsive workspace chrome for Python, Data Engineering, and System Design lesson players.
 *
 * Delegates layout, icon rail, collapsible curriculum tree, `⌘K` search, Save bookmark, and sticky
 * right TOC to the unified 4-pane `LearnStudyShell` (`layoutMode="workspace"`) so transitioning
 * from a public reading page into an authenticated workspace produces zero layout shift.
 */
export interface LessonWorkspaceShellProps {
  courseId: CourseId
  lessonId: string
  lessonTitle: string
  level: LeanTutorialLevel<TutorialLevelId>
  /** Percent of the LEVEL finished (see `levelProgressPercent`), not of this lesson. */
  levelProgressPercentage: number
  sections: Record<LessonSection, SectionStatus>
  active: LessonSection
  onSelectSection: (section: LessonSection) => void
  sectionOrder?: LessonSection[]
  sectionLabels?: Partial<Record<LessonSection, string>>
  centerRef: RefObject<HTMLElement | null>
  /** Optional override for the course breadcrumb link (e.g. preserving `?track=intern`). */
  backHref?: string
  /** Optional active curated track badge (e.g. `"Intern · 2 / 37"`). */
  trackBadge?: string
  /** True during Read phase so prose stays at a comfortable reading measure with the right TOC. */
  narrowContent?: boolean
  /** Use per-lesson progress for the 2px header meter instead of level completion percent. */
  calmChrome?: boolean
  /** 0–100 progress for the single 2px top-bar meter when `calmChrome` is enabled. */
  lessonProgressPercent?: number
  /** Section headings for the sticky right "Lesson contents" TOC during Read mode. */
  headings?: LessonHeading[]
  /** Next lesson link surfaced at the bottom of the right TOC rail. */
  nextLesson?: { title: string; href: string } | null
  children: ReactNode
}

export function LessonWorkspaceShell({
  courseId,
  lessonId,
  lessonTitle,
  level,
  levelProgressPercentage,
  sections,
  active,
  onSelectSection,
  sectionOrder = LESSON_SECTION_ORDER,
  sectionLabels,
  centerRef,
  backHref,
  trackBadge,
  narrowContent = false,
  calmChrome = false,
  lessonProgressPercent = 50,
  headings = [],
  nextLesson = null,
  children,
}: LessonWorkspaceShellProps) {
  const labelFor = (section: LessonSection) => sectionLabels?.[section] ?? SECTION_LABEL[section]
  const courseLabel = LEARN_COURSE_LABEL[courseId]
  const courseHref = backHref ?? trackPath(courseId)

  const topRightSlot = (
    <div className="flex items-center gap-2">
      {trackBadge && (
        <Link
          href={courseHref}
          className="border-border bg-muted/60 text-foreground hover:border-accent/50 hidden shrink-0 items-center rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors xl:inline-flex"
        >
          {trackBadge}
        </Link>
      )}
      <nav
        aria-label="Lesson stage"
        className="border-border bg-card inline-flex items-center rounded-md border p-0.5 text-xs"
      >
        {sectionOrder.map((section) => {
          const isActive = active === section
          const isDone = sections[section] === "completed"
          return (
            <button
              key={section}
              type="button"
              onClick={() => onSelectSection(section)}
              aria-current={isActive ? "step" : undefined}
              className={[
                "focus-visible:ring-accent/50 inline-flex cursor-pointer items-center gap-1 rounded px-2 py-0.5 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none",
                isActive
                  ? "bg-accent-strong text-accent-foreground"
                  : "text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              {isDone && !isActive && (
                <Check className="text-accent-strong h-3 w-3 shrink-0" aria-hidden="true" />
              )}
              <span>{labelFor(section)}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )

  return (
    <LearnStudyShell
      courseId={courseId}
      activeItemId={lessonId}
      isWorkspace
      layoutMode="workspace"
      breadcrumb={[
        { label: "Learn", href: LEARN_HUB_PATH },
        { label: courseLabel, href: courseHref },
        { label: level.title, href: levelPath(courseId, level.slug) },
        { label: lessonTitle },
      ]}
      headings={narrowContent ? headings : []}
      nextLesson={narrowContent ? nextLesson : null}
      saveTarget={{ id: lessonId, title: lessonTitle }}
      topRightSlot={topRightSlot}
      headerProgressPercent={calmChrome ? lessonProgressPercent : levelProgressPercentage}
      wideCenter={!narrowContent}
      scrollContainerRef={centerRef}
    >
      {children}
    </LearnStudyShell>
  )
}
