"use client"

import { useEffect, useMemo } from "react"
import Link from "next/link"
import { Check, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import { Header } from "@/components/header"
import { LevelSummaryRail } from "./LevelSummaryRail"
import { LessonPathCard } from "./LessonPathCard"
import { useLessonCompletion, type LessonCompletionTarget } from "./useCompletedLessons"
import { rememberLevel } from "@/lib/tutorials/level-preference"
import {
  computeLevelPath,
  withWorkspaceDestinations,
  type LevelListModel,
} from "@/lib/tutorials/level-path"
import { LEARN_COURSE_LABEL, trackPath } from "@/lib/tutorials/lesson-routes"
import type { CourseId, PythonLevelId, TutorialLevelId } from "@/lib/tutorials/types"

/**
 * The level's lesson list, rebuilt as a guided path (not a catalog). Shared by all three courses
 * (Python, SQL, and System Design) — only `courseId` / `courseLabel` differ. A slim breadcrumb bar, a
 * sticky resume-first summary rail, and a
 * right column of sections whose lessons pack into an auto-fill grid. Per-lesson status, progress,
 * minutes-left, and the Continue target are all computed from the (best-effort) completion overlay.
 *
 * This is the ONE place that decides where a lesson card goes. The level page is public now, so a
 * signed-out visitor must land on the public reading page and a signed-in learner must land in their
 * workspace; `withWorkspaceDestinations` performs that swap after auth resolves, and every child
 * (`LessonPathCard`, `LevelSummaryRail`) keeps consuming a single already-resolved `href`.
 */
export function LevelPathView({
  model,
  courseId,
  courseLabel = `Learn ${LEARN_COURSE_LABEL[courseId]}`,
}: {
  model: LevelListModel
  courseId: CourseId
  /** Breadcrumb label. Defaults to "Learn <Course>", which is what all three tracks use. */
  courseLabel?: string
}) {
  const { completed, signedIn, toggleLesson, setLessonsCompleted } = useLessonCompletion()
  const isPython = courseId === "python"
  const basePath = trackPath(courseId)
  const showProgress = signedIn || completed.size > 0

  // Keep the Python resume pointer (cs_py_level) in sync when a level page is opened directly.
  useEffect(() => {
    if (isPython) rememberLevel(model.id as PythonLevelId)
  }, [isPython, model.id])

  const path = useMemo(() => {
    const publicPath = computeLevelPath(model, completed, courseId)
    return signedIn ? withWorkspaceDestinations(publicPath) : publicPath
  }, [model, completed, courseId, signedIn])

  return (
    <div className="min-h-screen">
      {/* The full site header, then the course breadcrumb, so a learner is never cut off from
          Interview or Pricing. The summary rail's lg:top-20 clears the fixed header. */}
      <Header />
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 pt-20 sm:px-6">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
          <Link
            href="/learn"
            className="text-muted-foreground hover:text-foreground hidden shrink-0 transition-colors sm:inline"
          >
            Learn
          </Link>
          <ChevronRight
            className="text-muted-foreground/50 hidden h-3.5 w-3.5 shrink-0 sm:inline"
            aria-hidden="true"
          />
          <Link
            href={basePath}
            className="text-muted-foreground hover:text-foreground shrink-0 transition-colors"
          >
            {courseLabel}
          </Link>
          <ChevronRight
            className="text-muted-foreground/50 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span className="text-foreground truncate font-medium" aria-current="page">
            Level {model.id}
          </span>
        </nav>
        <Link
          href={basePath}
          className="text-muted-foreground hover:text-foreground hidden shrink-0 text-sm transition-colors sm:inline"
        >
          All levels
        </Link>
      </div>

      <div className="mx-auto max-w-[1200px] px-4 py-8 sm:px-6 lg:py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[280px_1fr] lg:gap-11">
          <LevelSummaryRail
            eyebrow={`Level ${model.id}`}
            title={model.title}
            tagline={model.tagline}
            path={path}
            showProgress={showProgress}
          />

          <main className="min-w-0">
            {path.isEmpty ? (
              <p className="border-border text-muted-foreground rounded-xl border border-dashed p-8 text-center text-sm">
                Lessons for this level are coming soon.
              </p>
            ) : (
              <div className="flex flex-col gap-10">
                {path.sections.map((section) => {
                  const levelId = model.id as TutorialLevelId
                  const moduleTargets: LessonCompletionTarget[] = section.lessons.map((node) => ({
                    lessonId: node.item.id,
                    levelId,
                  }))
                  const moduleComplete = section.total > 0 && section.done === section.total
                  return (
                    <section key={section.id} id={section.id} className="scroll-mt-24">
                      <div className="border-border flex flex-wrap items-start justify-between gap-3 border-b pb-3">
                        <div className="min-w-0">
                          <h2 className="text-foreground text-lg font-semibold">{section.title}</h2>
                          {section.description && (
                            <p className="text-muted-foreground mt-0.5 text-sm text-pretty">
                              {section.description}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setLessonsCompleted(moduleTargets, !moduleComplete, section.title)
                            }
                            className="border-border bg-background text-muted-foreground hover:border-accent/50 hover:text-foreground focus-visible:ring-accent/50 inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                          >
                            {moduleComplete ? "Reset module" : "Mark known"}
                          </button>
                          <span
                            className={cn(
                              "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums",
                              showProgress && section.status === "complete"
                                ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-800 dark:border-emerald-400/40 dark:text-emerald-400"
                                : "border-border text-muted-foreground"
                            )}
                          >
                            {showProgress && section.status === "complete" && (
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            )}
                            {showProgress
                              ? `${section.done}/${section.total}`
                              : `${section.total} ${section.total === 1 ? "lesson" : "lessons"}`}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(236px,1fr))] gap-3">
                        {section.lessons.map((node) => (
                          <LessonPathCard
                            key={node.item.id}
                            node={node}
                            onToggleDone={() =>
                              toggleLesson({ lessonId: node.item.id, levelId }, node.item.title)
                            }
                          />
                        ))}
                      </div>
                    </section>
                  )
                })}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  )
}
