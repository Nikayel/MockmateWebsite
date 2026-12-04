"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { Drawer } from "vaul"
import { ArrowRight, Check, ChevronLeft, ChevronRight, RotateCcw, X } from "lucide-react"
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
import { ProgressRing } from "./ProgressRing"

function useIsDesktop(): boolean {
  const [desktop, setDesktop] = useState(true)
  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return
    const mq = window.matchMedia("(min-width: 640px)")
    setDesktop(mq.matches)
    const onChange = (e: MediaQueryListEvent) => setDesktop(e.matches)
    mq.addEventListener("change", onChange)
    return () => mq.removeEventListener("change", onChange)
  }, [])
  return desktop
}

interface SheetModuleGroup {
  id: string
  title: string
  lessons: LeanSearchLesson[]
}

/**
 * Responsive Apple-HIG Level Inspector Sheet for `/learn/system-design`.
 *  - Desktop (`>=640px`): frosted 460px slide-over drawer from the right edge.
 *  - Mobile (`<640px`): native swipe-to-dismiss bottom sheet with drag handle (powered by Vaul).
 *
 * Replaces the permanently pinned 390px left sidebar so the spatial roadmap owns 100% width,
 * while giving learners direct 1-click lesson, module, and level checkoffs on every track.
 */
export function RoadmapLevelSheet({
  level,
  allLevels,
  lessonIndex,
  track,
  completed,
  signedIn,
  onClose,
  onSelectLevel,
  onToggleLesson,
  onSetLessonsCompleted,
}: {
  level: PathLevelSummary | null
  allLevels: readonly PathLevelSummary[]
  lessonIndex: readonly LeanSearchLesson[]
  track: SystemDesignTrack
  completed: ReadonlySet<string>
  signedIn: boolean
  onClose: () => void
  onSelectLevel: (levelId: number) => void
  onToggleLesson: (target: LessonCompletionTarget, title?: string) => void
  onSetLessonsCompleted: (
    targets: readonly LessonCompletionTarget[],
    markCompleted: boolean,
    label: string
  ) => void
}) {
  const isDesktop = useIsDesktop()

  const levelLessons = useMemo(() => {
    if (!level) return []
    return lessonIndex.filter((lesson) => lesson.levelId === level.id)
  }, [level, lessonIndex])

  const scopedLessons = useMemo(() => {
    if (!level) return []
    const inTrack = levelLessons.filter((l) => isLessonInTrack(l.id, level.id, track))
    const pool = inTrack.length > 0 ? inTrack : levelLessons
    return sortByTrackOrder(pool, track)
  }, [level, levelLessons, track])

  const scopedIdSet = useMemo(() => new Set(scopedLessons.map((l) => l.id)), [scopedLessons])

  const moduleGroups = useMemo<SheetModuleGroup[]>(() => {
    if (!level || levelLessons.length === 0) return []
    const map = new Map<string, SheetModuleGroup>()
    for (const lesson of levelLessons) {
      const id = lesson.moduleId ?? `level-${level.id}`
      const title = lesson.moduleTitle ?? level.title
      const existing = map.get(id)
      if (existing) existing.lessons.push(lesson)
      else map.set(id, { id, title, lessons: [lesson] })
    }
    return Array.from(map.values())
  }, [level, levelLessons])

  const handleStep = (delta: -1 | 1) => {
    if (!level || allLevels.length === 0) return
    const idx = allLevels.findIndex((l) => l.id === level.id)
    if (idx === -1) return
    const next = allLevels[(idx + delta + allLevels.length) % allLevels.length]
    if (next) onSelectLevel(next.id)
  }

  const totalCount = scopedLessons.length > 0 ? scopedLessons.length : (level?.lessons.length ?? 0)
  const doneCount =
    scopedLessons.length > 0
      ? scopedLessons.filter((l) => completed.has(l.id)).length
      : (level?.lessons.filter((l) => completed.has(l.id)).length ?? 0)
  const allDone = totalCount > 0 && doneCount >= totalCount
  const percent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0
  const displayHours =
    track.lessonIds && scopedLessons.length > 0
      ? Math.max(
          0.5,
          Math.round((scopedLessons.reduce((sum, l) => sum + l.estimatedMinutes, 0) / 60) * 2) / 2
        )
      : (level?.estimatedHours ?? 0)

  const prereqs = level ? (LEVEL_PREREQUISITES[level.id] ?? []) : []
  const nextLesson = scopedLessons.find((l) => !completed.has(l.id)) ?? scopedLessons[0] ?? null
  const primaryHref = level
    ? nextLesson
      ? appendTrackParam(
          signedIn
            ? lessonWorkspacePath("system-design", nextLesson.levelSlug, nextLesson.id)
            : publicLessonPath("system-design", nextLesson.levelSlug, nextLesson.id),
          track.id
        )
      : levelPath("system-design", level.slug)
    : "/learn/system-design"

  const levelTargets: LessonCompletionTarget[] = level
    ? (scopedLessons.length > 0 ? scopedLessons : level.lessons).map((item) => ({
        lessonId: item.id,
        levelId: level.id as TutorialLevelId,
      }))
    : []

  return (
    <Drawer.Root
      open={level !== null}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      direction={isDesktop ? "right" : "bottom"}
    >
      <Drawer.Portal>
        <Drawer.Overlay className="bg-foreground/25 fixed inset-0 z-40 backdrop-blur-[2px]" />
        <Drawer.Content
          className={[
            "border-border bg-card/95 fixed z-50 flex flex-col shadow-2xl backdrop-blur-xl focus:outline-none",
            isDesktop
              ? "top-0 right-0 bottom-0 w-full max-w-[460px] border-l"
              : "right-0 bottom-0 left-0 max-h-[88dvh] rounded-t-3xl border-t",
          ].join(" ")}
        >
          {level && (
            <>
              {/* Mobile swipe handle */}
              {!isDesktop && (
                <div className="flex shrink-0 justify-center pt-3 pb-1" aria-hidden="true">
                  <span className="bg-border h-1.5 w-11 rounded-full" />
                </div>
              )}

              {/* Sheet Header */}
              <div className="border-border shrink-0 border-b px-5 pt-4 pb-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="bg-accent/15 text-accent-strong rounded-full px-2.5 py-0.5 text-xs font-semibold">
                      LEVEL {level.id}
                    </span>
                    {prereqs.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1">
                        <span className="text-muted-foreground text-xs">Builds on</span>
                        {prereqs.map((pid) => (
                          <button
                            key={pid}
                            type="button"
                            onClick={() => onSelectLevel(pid)}
                            className="border-border bg-background text-foreground hover:border-accent/50 hover:text-accent-strong focus-visible:ring-accent/50 rounded-full border px-2 py-0.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                          >
                            L{pid}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleStep(-1)}
                      aria-label="Previous level"
                      className="text-muted-foreground hover:bg-muted/70 hover:text-foreground focus-visible:ring-accent/50 flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStep(1)}
                      aria-label="Next level"
                      className="text-muted-foreground hover:bg-muted/70 hover:text-foreground focus-visible:ring-accent/50 flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={onClose}
                      aria-label="Close level inspector"
                      className="text-muted-foreground hover:bg-muted/70 hover:text-foreground focus-visible:ring-accent/50 ml-1 flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus-visible:ring-2 focus-visible:outline-none"
                    >
                      <X className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <Drawer.Title className="text-foreground mt-2.5 text-lg font-semibold tracking-tight text-balance">
                  {level.title}
                </Drawer.Title>
                <Drawer.Description className="text-muted-foreground mt-1 text-sm text-pretty">
                  {level.tagline}
                </Drawer.Description>

                {/* Live Progress Strip + 1-Click "Already know all" */}
                <div className="bg-muted/40 mt-4 flex items-center justify-between gap-3 rounded-xl px-3 py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ProgressRing size={34} strokeWidth={3} percent={percent} complete={allDone}>
                      {allDone ? (
                        <Check
                          className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                          strokeWidth={2.5}
                          aria-hidden="true"
                        />
                      ) : (
                        <span className="text-foreground text-xs font-semibold tabular-nums">
                          {percent}%
                        </span>
                      )}
                    </ProgressRing>
                    <div className="min-w-0">
                      <p className="text-foreground truncate text-xs font-semibold tabular-nums">
                        {doneCount} of {totalCount} done
                      </p>
                      <p className="text-muted-foreground truncate text-xs">
                        {track.shortLabel} track · ~{displayHours}h
                      </p>
                    </div>
                  </div>

                  {levelTargets.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        onSetLessonsCompleted(levelTargets, !allDone, `Level ${level.id}`)
                      }
                      className="border-border bg-card text-foreground hover:border-accent/50 focus-visible:ring-accent/50 inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none active:scale-[0.98]"
                    >
                      {allDone ? (
                        <>
                          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Reset level</span>
                        </>
                      ) : (
                        <>
                          <Check
                            className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                          <span>Already know all</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable Module-Grouped Lesson Checklist */}
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
                {moduleGroups.length > 0 ? (
                  <div className="space-y-5">
                    {moduleGroups.map((mod, modIndex) => {
                      const modDone = mod.lessons.every((l) => completed.has(l.id))
                      const modTargets: LessonCompletionTarget[] = mod.lessons.map((l) => ({
                        lessonId: l.id,
                        levelId: l.levelId as TutorialLevelId,
                      }))
                      return (
                        <section key={mod.id} aria-label={mod.title}>
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
                                {String(modIndex + 1).padStart(2, "0")}
                              </span>
                              <h3 className="text-foreground truncate text-xs font-semibold tracking-wide uppercase">
                                {mod.title}
                              </h3>
                            </div>
                            <button
                              type="button"
                              onClick={() => onSetLessonsCompleted(modTargets, !modDone, mod.title)}
                              className="text-muted-foreground hover:text-accent-strong focus-visible:ring-accent/50 shrink-0 rounded px-1.5 py-0.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                            >
                              {modDone ? "Reset" : "Mark module"}
                            </button>
                          </div>

                          <ul className="space-y-1">
                            {mod.lessons.map((lesson) => {
                              const isDone = completed.has(lesson.id)
                              const inTrack = track.id === "full" || scopedIdSet.has(lesson.id)
                              const baseHref = signedIn
                                ? lessonWorkspacePath("system-design", lesson.levelSlug, lesson.id)
                                : publicLessonPath("system-design", lesson.levelSlug, lesson.id)
                              const lessonHref = appendTrackParam(baseHref, track.id)

                              return (
                                <li
                                  key={lesson.id}
                                  className={[
                                    "hover:bg-muted/50 group flex items-center gap-2 rounded-xl px-2 py-1.5 transition-colors",
                                    inTrack ? "" : "opacity-60",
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
                                    aria-label={
                                      isDone
                                        ? `Unmark ${lesson.title} as done`
                                        : `Mark ${lesson.title} as done`
                                    }
                                    aria-pressed={isDone}
                                    className="focus-visible:ring-accent/50 flex h-8 w-8 shrink-0 items-center justify-center rounded-full focus-visible:ring-2 focus-visible:outline-none"
                                  >
                                    <span
                                      className={[
                                        "flex h-5 w-5 items-center justify-center rounded-full border transition-all duration-150",
                                        isDone
                                          ? "border-emerald-600 bg-emerald-600 text-white dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
                                          : "border-border bg-background group-hover:border-accent/60",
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
                                    href={lessonHref}
                                    onClick={onClose}
                                    className="focus-visible:ring-accent/50 flex min-w-0 flex-1 items-center justify-between gap-2 rounded-lg py-1 pr-1 focus-visible:ring-2 focus-visible:outline-none"
                                  >
                                    <span
                                      className={[
                                        "truncate text-sm",
                                        isDone
                                          ? "text-muted-foreground line-through"
                                          : "text-foreground font-medium",
                                      ].join(" ")}
                                    >
                                      {lesson.title}
                                    </span>
                                    <span className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs tabular-nums">
                                      <span>{lesson.estimatedMinutes}m</span>
                                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </span>
                                  </Link>
                                </li>
                              )
                            })}
                          </ul>
                        </section>
                      )
                    })}
                  </div>
                ) : (
                  <ol className="divide-border divide-y">
                    {level.modules.map((mod, i) => (
                      <li key={mod.id} className="flex items-baseline gap-3 py-2.5 text-sm">
                        <span className="text-muted-foreground font-mono text-xs tabular-nums">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="text-foreground flex-1 font-medium">{mod.title}</span>
                        <span className="text-muted-foreground text-xs tabular-nums">
                          {mod.lessonCount} lessons
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {/* Sticky Footer */}
              <div className="border-border bg-card/90 shrink-0 border-t px-5 py-3.5">
                <div className="flex items-center gap-2.5">
                  <Link
                    href={primaryHref}
                    onClick={onClose}
                    className="bg-accent-strong text-accent-foreground hover:bg-accent/90 focus-visible:ring-accent/50 inline-flex h-10 min-w-0 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-all focus-visible:ring-2 focus-visible:outline-none active:scale-[0.99]"
                  >
                    <span className="truncate">
                      {allDone
                        ? `Review Level ${level.id}`
                        : nextLesson
                          ? `${doneCount > 0 ? "Continue" : "Start"}: ${nextLesson.title}`
                          : `Start Level ${level.id}`}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Link>
                  <Link
                    href={levelPath("system-design", level.slug)}
                    onClick={onClose}
                    className="border-border bg-background text-foreground hover:border-accent/50 focus-visible:ring-accent/50 inline-flex h-10 shrink-0 items-center rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    Overview
                  </Link>
                </div>
              </div>
            </>
          )}
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  )
}
