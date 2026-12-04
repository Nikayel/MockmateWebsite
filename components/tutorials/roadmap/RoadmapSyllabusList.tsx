"use client"

import Link from "next/link"
import { Check, ChevronDown, RotateCcw } from "lucide-react"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import type { TutorialLevelId } from "@/lib/tutorials/types"
import type { groupSystemDesignLevels } from "@/lib/tutorials/system-design/sections"
import {
  appendTrackParam,
  isLessonInTrack,
  type LeanSearchLesson,
  type SystemDesignTrack,
} from "@/lib/tutorials/system-design/tracks"
import { levelPath, lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"
import type { LessonCompletionTarget } from "../useCompletedLessons"
import type { RoadmapStatusFilter, RoadmapViewMode } from "./RoadmapControlDock"

type SyllabusArc = ReturnType<typeof groupSystemDesignLevels<PathLevelSummary>>[number]

/**
 * Canonical `<details>` level-by-level syllabus for `/learn/system-design`.
 * Always present in the initial SSR HTML so crawlers and JS-disabled readers get every level
 * `<a href>` exactly once (collapsed by default in Map mode; expanded with inline 1-click lesson
 * checkoffs in List mode).
 */
export function RoadmapSyllabusList({
  arcs,
  openArcs,
  onToggleArc,
  viewMode,
  statusFilter,
  track,
  completed,
  signedIn,
  lessonsByLevelId,
  onInspectLevel,
  onToggleLesson,
  onSetLessonsCompleted,
}: {
  arcs: readonly SyllabusArc[]
  openArcs: Readonly<Record<string, boolean>>
  onToggleArc: (sectionId: string, open: boolean) => void
  viewMode: RoadmapViewMode
  statusFilter: RoadmapStatusFilter
  track: SystemDesignTrack
  completed: ReadonlySet<string>
  signedIn: boolean
  lessonsByLevelId: ReadonlyMap<number, readonly LeanSearchLesson[]>
  onInspectLevel: (levelId: number) => void
  onToggleLesson: (target: LessonCompletionTarget, title?: string) => void
  onSetLessonsCompleted: (
    targets: readonly LessonCompletionTarget[],
    markCompleted: boolean,
    label: string
  ) => void
}) {
  return (
    <div className="flex flex-col gap-3 pt-2">
      {viewMode === "map" && (
        <p className="text-muted-foreground px-1 text-xs font-semibold tracking-[0.16em] uppercase">
          Full level-by-level syllabus
        </p>
      )}
      {arcs.map(({ section, levels: arcLevels }) => {
        const isOpen = openArcs[section.id] ?? false
        return (
          <details
            key={section.id}
            open={isOpen}
            onToggle={(e) => onToggleArc(section.id, (e.currentTarget as HTMLDetailsElement).open)}
            className="group border-border bg-card/50 rounded-2xl border"
          >
            <summary className="hover:bg-accent/[0.03] focus-visible:ring-accent/50 flex cursor-pointer list-none items-start gap-3 rounded-2xl p-4 transition-colors marker:content-none focus-visible:ring-2 focus-visible:outline-none sm:p-5 [&::-webkit-details-marker]:hidden">
              <ChevronDown
                className="text-muted-foreground mt-0.5 h-4 w-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <h2 className="text-accent-strong text-xs font-semibold tracking-[0.18em] uppercase">
                  {section.title}
                </h2>
                <p className="text-muted-foreground mt-1 text-sm text-pretty">{section.blurb}</p>
                <p className="text-muted-foreground mt-1.5 text-xs tabular-nums">
                  {arcLevels.length} {arcLevels.length === 1 ? "level" : "levels"}
                  {" · "}
                  {arcLevels.reduce((total, level) => total + level.lessons.length, 0)} lessons
                </p>
              </div>
            </summary>

            <ol className="space-y-3 px-4 pb-5 sm:px-5">
              {arcLevels.map((level) => {
                const lessonCount = level.lessons.length
                const doneCount = level.lessons.filter((l) => completed.has(l.id)).length
                const isComplete = lessonCount > 0 && doneCount === lessonCount
                const levelTargets: LessonCompletionTarget[] = level.lessons.map((lsn) => ({
                  lessonId: lsn.id,
                  levelId: level.id as TutorialLevelId,
                }))
                const indexedLessons = lessonsByLevelId.get(level.id) ?? []

                return (
                  <li
                    key={level.id}
                    className="border-border bg-card rounded-xl border p-4 transition-colors"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <Link
                        href={levelPath("system-design", level.slug)}
                        className="group/link focus-visible:ring-accent/50 min-w-0 flex-1 rounded-md focus-visible:ring-2 focus-visible:outline-none"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={[
                              "inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                              isComplete
                                ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-zinc-950"
                                : "bg-accent/15 text-accent-strong",
                            ].join(" ")}
                          >
                            {isComplete ? (
                              <Check className="h-3.5 w-3.5" strokeWidth={2.8} aria-hidden="true" />
                            ) : (
                              `L${level.id}`
                            )}
                          </span>
                          <h3 className="text-foreground group-hover/link:text-accent-strong text-sm font-semibold text-balance transition-colors">
                            {level.title}
                          </h3>
                        </div>
                        <p className="text-muted-foreground mt-1 text-sm text-pretty">
                          {level.tagline}
                        </p>
                        <p className="text-muted-foreground mt-2 text-xs tabular-nums">
                          {lessonCount === 0
                            ? "Lessons coming soon"
                            : `${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}`}{" "}
                          · ~{level.estimatedHours}h
                          {doneCount > 0 && (
                            <span
                              className={
                                isComplete
                                  ? "font-medium text-emerald-800 dark:text-emerald-400"
                                  : "text-accent-strong font-medium"
                              }
                            >
                              {" · "}
                              {doneCount}/{lessonCount} done
                            </span>
                          )}
                        </p>
                      </Link>

                      {levelTargets.length > 0 && (
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onInspectLevel(level.id)}
                            className="border-border bg-background text-foreground hover:border-accent/50 focus-visible:ring-accent/50 inline-flex h-8 items-center rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                          >
                            Inspect
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onSetLessonsCompleted(levelTargets, !isComplete, `Level ${level.id}`)
                            }
                            className="border-border bg-background text-foreground hover:border-accent/50 focus-visible:ring-accent/50 inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                          >
                            {isComplete ? (
                              <>
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Reset</span>
                              </>
                            ) : (
                              <>
                                <Check
                                  className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                                <span>Mark known</span>
                              </>
                            )}
                          </button>
                        </div>
                      )}
                    </div>

                    {viewMode === "list" && indexedLessons.length > 0 && (
                      <ul className="border-border mt-3 divide-y border-t pt-2">
                        {indexedLessons
                          .filter((lsn) => {
                            if (!isLessonInTrack(lsn.id, level.id, track)) return false
                            const isDone = completed.has(lsn.id)
                            if (statusFilter === "done") return isDone
                            if (statusFilter === "todo") return !isDone
                            return true
                          })
                          .map((lesson) => {
                            const isDone = completed.has(lesson.id)
                            const base = signedIn
                              ? lessonWorkspacePath("system-design", lesson.levelSlug, lesson.id)
                              : publicLessonPath("system-design", lesson.levelSlug, lesson.id)
                            return (
                              <li
                                key={lesson.id}
                                className="flex items-center gap-2.5 py-2 text-sm"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    onToggleLesson(
                                      {
                                        lessonId: lesson.id,
                                        levelId: lesson.levelId as TutorialLevelId,
                                      },
                                      lesson.title
                                    )
                                  }
                                  aria-label={
                                    isDone
                                      ? `Unmark ${lesson.title} done`
                                      : `Mark ${lesson.title} done`
                                  }
                                  aria-pressed={isDone}
                                  className="focus-visible:ring-accent/50 flex h-7 w-7 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
                                >
                                  <span
                                    className={[
                                      "flex h-5 w-5 items-center justify-center rounded-full border transition-colors",
                                      isDone
                                        ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                                        : "border-border bg-background hover:border-accent/60",
                                    ].join(" ")}
                                  >
                                    {isDone && (
                                      <Check
                                        className="h-3 w-3"
                                        strokeWidth={2.8}
                                        aria-hidden="true"
                                      />
                                    )}
                                  </span>
                                </button>
                                <Link
                                  href={appendTrackParam(base, track.id)}
                                  className={[
                                    "hover:text-accent-strong min-w-0 flex-1 truncate transition-colors",
                                    isDone
                                      ? "text-muted-foreground line-through"
                                      : "text-foreground font-medium",
                                  ].join(" ")}
                                >
                                  {lesson.title}
                                </Link>
                                <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                                  {lesson.estimatedMinutes}m
                                </span>
                              </li>
                            )
                          })}
                      </ul>
                    )}
                  </li>
                )
              })}
            </ol>
          </details>
        )
      })}
    </div>
  )
}
