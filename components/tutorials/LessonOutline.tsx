"use client"

import Link from "next/link"
import { Check, ChevronDown, PanelLeftClose } from "lucide-react"
import { LESSON_SECTION_ORDER } from "@/lib/stores/tutorial-store"
import { PHASE_ICON, SECTION_HINT, SECTION_LABEL } from "./lessonPhases"
import { lessonWorkspacePath } from "@/lib/tutorials/lesson-routes"
import type { CourseId, LessonSection, SectionStatus } from "@/lib/tutorials/types"

/**
 * The lesson workspace's left outline (expanded desktop rail & mobile navigation drawer):
 * Read -> Apply/Design -> Practice stepper plus full level module outline (or fallback Up next).
 */
export interface UpNextLesson {
  id: string
  title: string
  levelSlug: string
  isCompleted: boolean
}

export interface OutlineModuleGroup {
  id: string
  title: string
  lessons: UpNextLesson[]
}

export function LessonOutline({
  sections,
  active,
  onSelect,
  upNext,
  courseId,
  onCollapse,
  sectionOrder = LESSON_SECTION_ORDER,
  sectionLabels,
  levelModules,
  currentLessonId,
  onNavigateLesson,
}: {
  sections: Record<LessonSection, SectionStatus>
  active: LessonSection
  onSelect: (section: LessonSection) => void
  upNext: UpNextLesson[]
  courseId: CourseId
  onCollapse?: () => void
  sectionOrder?: LessonSection[]
  sectionLabels?: Partial<Record<LessonSection, string>>
  /** Full module-grouped lesson list for this level. Replaces the 5-item flat Up next list when provided. */
  levelModules?: OutlineModuleGroup[]
  currentLessonId?: string
  /** Optional callback invoked when a learner clicks a lesson link (e.g. closes mobile drawer). */
  onNavigateLesson?: () => void
}) {
  const labelFor = (section: LessonSection) => sectionLabels?.[section] ?? SECTION_LABEL[section]

  return (
    <div className="flex flex-col gap-7">
      <nav aria-label="Lesson sections">
        <div className="mb-3 flex items-center justify-between gap-2">
          <p className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
            This lesson
          </p>
          {onCollapse && (
            <button
              type="button"
              onClick={onCollapse}
              aria-label="Collapse lesson outline"
              aria-expanded={true}
              title="Collapse outline"
              className="text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:ring-accent/50 -mr-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <ol className="relative">
          {sectionOrder.map((section, i) => {
            const isActive = active === section
            const isDone = sections[section] === "completed"
            const isLast = i === sectionOrder.length - 1
            const Icon = PHASE_ICON[section]
            return (
              <li key={section} className="relative flex gap-3">
                <div className="flex flex-col items-center">
                  <span
                    className={[
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                      isDone
                        ? "bg-accent-strong text-accent-foreground border-transparent"
                        : isActive
                          ? "border-accent text-accent-strong"
                          : "border-border text-muted-foreground",
                    ].join(" ")}
                    aria-hidden="true"
                  >
                    {isDone ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </span>
                  {!isLast && (
                    <span
                      className={[
                        "my-1 w-px flex-1 transition-colors",
                        isDone ? "bg-accent" : "bg-border",
                      ].join(" ")}
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => onSelect(section)}
                  aria-current={isActive ? "step" : undefined}
                  className={[
                    "focus-visible:ring-accent/50 mb-3 flex-1 rounded-lg px-3 py-2 text-left transition-colors focus-visible:ring-2 focus-visible:outline-none",
                    isActive ? "bg-accent/[0.07]" : "hover:bg-muted/50",
                  ].join(" ")}
                >
                  <span
                    className={[
                      "block text-sm font-medium",
                      isActive ? "text-foreground" : "text-muted-foreground",
                    ].join(" ")}
                  >
                    {labelFor(section)}
                  </span>
                  <span className="text-muted-foreground block text-xs">
                    {SECTION_HINT[section]}
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </nav>

      {levelModules && levelModules.length > 0 ? (
        <nav aria-label="Level syllabus">
          <p className="text-muted-foreground mb-3 text-xs font-semibold tracking-wide uppercase">
            In this level
          </p>
          <div className="flex flex-col gap-2">
            {levelModules.map((mod) => {
              const containsCurrent = mod.lessons.some((l) => l.id === currentLessonId)
              const doneInMod = mod.lessons.filter((l) => l.isCompleted).length
              return (
                <details
                  key={mod.id}
                  open={containsCurrent || levelModules.length <= 2}
                  className="group"
                >
                  <summary className="text-foreground hover:bg-muted/50 focus-visible:ring-accent/50 flex cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors marker:content-none focus-visible:ring-2 focus-visible:outline-none [&::-webkit-details-marker]:hidden">
                    <ChevronDown
                      className="text-muted-foreground h-3.5 w-3.5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 flex-1 truncate">{mod.title}</span>
                    <span className="text-muted-foreground shrink-0 font-normal tabular-nums">
                      {doneInMod}/{mod.lessons.length}
                    </span>
                  </summary>
                  <ul className="mt-1 space-y-0.5 pl-2">
                    {mod.lessons.map((lesson) => {
                      const isCurrent = lesson.id === currentLessonId
                      return (
                        <li key={lesson.id}>
                          <Link
                            href={lessonWorkspacePath(courseId, lesson.levelSlug, lesson.id)}
                            onClick={onNavigateLesson}
                            aria-current={isCurrent ? "page" : undefined}
                            className={[
                              "group/item focus-visible:ring-accent/50 flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none",
                              isCurrent
                                ? "bg-accent/10 text-foreground font-semibold"
                                : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                            ].join(" ")}
                          >
                            <span
                              className={[
                                "flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                                lesson.isCompleted
                                  ? "bg-accent-strong text-accent-foreground"
                                  : isCurrent
                                    ? "border-accent border-2"
                                    : "border-border border",
                              ].join(" ")}
                              aria-hidden="true"
                            >
                              {lesson.isCompleted && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <span className="min-w-0 flex-1 truncate">{lesson.title}</span>
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                </details>
              )
            })}
          </div>
        </nav>
      ) : (
        upNext.length > 0 && (
          <div>
            <p className="text-muted-foreground mb-3 text-xs font-semibold tracking-wide uppercase">
              Up next
            </p>
            <ul className="space-y-1">
              {upNext.map((lesson) => (
                <li key={lesson.id}>
                  <Link
                    href={lessonWorkspacePath(courseId, lesson.levelSlug, lesson.id)}
                    onClick={onNavigateLesson}
                    className="group focus-visible:ring-accent/50 hover:bg-muted/50 flex items-center gap-2.5 rounded-lg px-3 py-2 transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span
                      className={[
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                        lesson.isCompleted
                          ? "bg-accent-strong text-accent-foreground"
                          : "border-border border",
                      ].join(" ")}
                      aria-hidden="true"
                    >
                      {lesson.isCompleted && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span className="text-muted-foreground group-hover:text-foreground truncate text-sm transition-colors">
                      {lesson.title}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )
      )}
    </div>
  )
}
