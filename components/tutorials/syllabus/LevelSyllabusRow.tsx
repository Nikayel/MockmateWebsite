"use client"

import { useMemo } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import type { TutorialLevelId } from "@/lib/tutorials/types"
import {
  LEVEL_PREREQUISITES,
  appendTrackParam,
  isLessonInTrack,
  sortByTrackOrder,
  type LeanSearchLesson,
  type SystemDesignTrack,
} from "@/lib/tutorials/system-design/tracks"
import { levelPath, lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"
import type { LessonCompletionTarget } from "../useCompletedLessons"

interface ModuleGroup {
  id: string
  title: string
  lessons: LeanSearchLesson[]
}

/**
 * Single typographic level row for the Book Syllabus on `/learn/system-design`.
 * Clicking the row expands its lessons inline; helpful background links appear ONLY when opened,
 * never as arrows on the main view. Keeps one canonical `<a href>` per level in initial SSR HTML.
 */
export function LevelSyllabusRow({
  level,
  levelById,
  lessons,
  inTrack,
  isOpen,
  nextLessonId,
  track,
  completed,
  signedIn,
  onToggleOpen,
  onJumpToLevel,
  onToggleLesson,
  onSetLessonsCompleted,
}: {
  level: PathLevelSummary
  levelById: ReadonlyMap<number, PathLevelSummary>
  lessons: readonly LeanSearchLesson[]
  inTrack: boolean
  isOpen: boolean
  nextLessonId: string | null
  track: SystemDesignTrack
  completed: ReadonlySet<string>
  signedIn: boolean
  onToggleOpen: () => void
  onJumpToLevel: (levelId: number) => void
  onToggleLesson: (target: LessonCompletionTarget, title?: string) => void
  onSetLessonsCompleted: (
    targets: readonly LessonCompletionTarget[],
    markCompleted: boolean,
    label: string
  ) => void
}) {
  const shortTitle = level.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, "")

  const scopedRefs = useMemo(() => {
    const matched = level.lessons.filter((l) => isLessonInTrack(l.id, level.id, track))
    return matched.length > 0 ? matched : level.lessons
  }, [level.lessons, level.id, track])

  const totalCount = scopedRefs.length
  const doneCount = scopedRefs.filter((l) => completed.has(l.id)).length
  const isComplete = totalCount > 0 && doneCount >= totalCount

  const scopedIdSet = useMemo(() => new Set(scopedRefs.map((l) => l.id)), [scopedRefs])

  const moduleGroups = useMemo<ModuleGroup[]>(() => {
    if (!isOpen || lessons.length === 0) return []
    const ordered = track.lessonIds ? sortByTrackOrder(lessons, track) : lessons
    const map = new Map<string, ModuleGroup>()
    for (const lesson of ordered) {
      const id = lesson.moduleId ?? `level-${level.id}`
      const title = lesson.moduleTitle ?? shortTitle
      const existing = map.get(id)
      if (existing) existing.lessons.push(lesson)
      else map.set(id, { id, title, lessons: [lesson] })
    }
    return Array.from(map.values())
  }, [isOpen, lessons, track, level.id, shortTitle])

  const prereqs = LEVEL_PREREQUISITES[level.id] ?? []
  const levelTargets: LessonCompletionTarget[] = scopedRefs.map((lsn) => ({
    lessonId: lsn.id,
    levelId: level.id as TutorialLevelId,
  }))

  return (
    <li
      id={`sd-level-${level.id}`}
      className={["scroll-mt-24 transition-opacity", inTrack ? "opacity-100" : "opacity-45"].join(
        " "
      )}
    >
      <div className="hover:bg-muted/50 grid grid-cols-[28px_minmax(0,1fr)_auto] items-baseline gap-3 px-1.5 py-3.5 transition-colors">
        <span className="text-muted-foreground font-mono text-xs tabular-nums">
          {String(level.id).padStart(2, "0")}
        </span>

        <div className="min-w-0">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={isOpen}
            className="focus-visible:ring-foreground block w-full text-left focus-visible:ring-2 focus-visible:outline-none"
          >
            <span
              className={[
                "text-foreground block text-[15px] leading-snug tracking-tight text-balance",
                isOpen ? "font-semibold" : "font-medium",
              ].join(" ")}
            >
              {shortTitle}
            </span>
            <span className="text-muted-foreground mt-0.5 hidden text-xs leading-relaxed text-pretty sm:block">
              {level.tagline}
            </span>
          </button>
        </div>

        <div className="flex shrink-0 items-baseline gap-3">
          <button
            type="button"
            onClick={onToggleOpen}
            aria-expanded={isOpen}
            className={[
              "focus-visible:ring-foreground font-mono text-xs tabular-nums focus-visible:ring-2 focus-visible:outline-none",
              isComplete ? "text-success font-medium" : "text-muted-foreground",
            ].join(" ")}
          >
            {isComplete
              ? `✓ ${doneCount}/${totalCount}`
              : doneCount > 0
                ? `${doneCount}/${totalCount}`
                : `${totalCount} lessons`}
          </button>
          <Link
            href={levelPath("system-design", level.slug)}
            aria-label={level.title}
            title={`Open ${level.title}`}
            className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground text-xs underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
          >
            Index
          </Link>
        </div>
      </div>

      {/* Inline disclosure — prereqs & lessons appear ONLY when opened */}
      {isOpen && (
        <div className="pb-6 pl-0 sm:pl-10">
          <div className="border-border mb-4 flex flex-wrap items-baseline justify-between gap-3 border-b pb-3 text-xs">
            <p className="text-muted-foreground">
              {prereqs.length > 0 ? (
                <>
                  Helpful background:{" "}
                  {prereqs.map((pid, idx) => {
                    const prereq = levelById.get(pid)
                    const label = prereq
                      ? `Level ${pid} (${prereq.title.replace(/^Level\s+\d+\s*[:—-]\s*/i, "")})`
                      : `Level ${pid}`
                    return (
                      <span key={pid}>
                        {idx > 0 && ", "}
                        <button
                          type="button"
                          onClick={() => onJumpToLevel(pid)}
                          className="text-foreground decoration-border hover:decoration-foreground focus-visible:ring-foreground underline underline-offset-3 focus-visible:ring-2 focus-visible:outline-none"
                        >
                          {label}
                        </button>
                      </span>
                    )
                  })}
                </>
              ) : (
                "No prior level required."
              )}
            </p>

            {levelTargets.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  onSetLessonsCompleted(levelTargets, !isComplete, `Level ${level.id}`)
                }
                className="text-muted-foreground hover:text-foreground focus-visible:ring-foreground shrink-0 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none"
              >
                {isComplete ? "Unmark all" : "Mark all done"}
              </button>
            )}
          </div>

          {moduleGroups.length > 0 ? (
            <div className="space-y-5">
              {moduleGroups.map((mod) => (
                <div key={mod.id}>
                  <h3 className="text-muted-foreground mb-1.5 text-xs font-semibold">
                    {mod.title}
                  </h3>
                  <ul className="space-y-0.5">
                    {mod.lessons.map((lesson) => {
                      const done = completed.has(lesson.id)
                      const isNext = lesson.id === nextLessonId && !done
                      const inScopedTrack = track.id === "full" || scopedIdSet.has(lesson.id)
                      const baseHref = signedIn
                        ? lessonWorkspacePath("system-design", lesson.levelSlug, lesson.id)
                        : publicLessonPath("system-design", lesson.levelSlug, lesson.id)
                      return (
                        <li
                          key={lesson.id}
                          className={[
                            "flex items-center gap-2.5 py-1.5 text-sm",
                            inScopedTrack ? "" : "opacity-50",
                          ].join(" ")}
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
                            aria-pressed={done}
                            aria-label={
                              done
                                ? `Unmark ${lesson.title} as done`
                                : `Mark ${lesson.title} as done`
                            }
                            className="focus-visible:ring-foreground flex h-6 w-6 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
                          >
                            <span
                              className={[
                                "flex h-4 w-4 items-center justify-center rounded-full border transition-colors",
                                done
                                  ? "border-success bg-success text-success-foreground"
                                  : "border-muted-foreground hover:border-foreground",
                              ].join(" ")}
                            >
                              {done && (
                                <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                              )}
                            </span>
                          </button>

                          <Link
                            href={appendTrackParam(baseHref, track.id)}
                            className={[
                              "focus-visible:ring-foreground min-w-0 flex-1 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:outline-none",
                              done
                                ? "text-muted-foreground line-through"
                                : isNext
                                  ? "text-foreground font-semibold"
                                  : "text-foreground",
                            ].join(" ")}
                          >
                            <span>{lesson.title}</span>
                            {isNext && (
                              <span className="text-muted-foreground ml-2 font-mono text-xs font-normal">
                                next
                              </span>
                            )}
                          </Link>

                          <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
                            {lesson.estimatedMinutes}m
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              ))}
            </div>
          ) : (
            <ul className="space-y-1 text-sm">
              {level.modules.map((mod) => (
                <li key={mod.id} className="text-muted-foreground flex justify-between py-1">
                  <span>{mod.title}</span>
                  <span className="font-mono text-xs tabular-nums">{mod.lessonCount} lessons</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </li>
  )
}
