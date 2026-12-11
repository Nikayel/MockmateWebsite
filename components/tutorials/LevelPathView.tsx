"use client"

import { useEffect, useMemo } from "react"
import Link from "next/link"
import { Check } from "lucide-react"
import { cn } from "@/lib/utils"
import { LearnStudyShell } from "@/components/learn/study-shell/LearnStudyShell"
import { LevelSummaryRail } from "./LevelSummaryRail"
import { LessonPathCard } from "./LessonPathCard"
import { useLessonCompletion, type LessonCompletionTarget } from "./useCompletedLessons"
import { rememberLevel } from "@/lib/tutorials/level-preference"
import {
  computeLevelPath,
  withWorkspaceDestinations,
  type LevelListModel,
} from "@/lib/tutorials/level-path"
import { LEARN_COURSE_LABEL, LEARN_HUB_PATH, trackPath } from "@/lib/tutorials/lesson-routes"
import type { CourseId, PythonLevelId, TutorialLevelId } from "@/lib/tutorials/types"

/**
 * The level's lesson list, rendered inside the unified 4-pane `LearnStudyShell` (`wideCenter`) so
 * navigating between a course landing, a level index, and a lesson produces zero chrome shift.
 *
 * This is the ONE place that decides where a level's lesson cards go: public reading pages for
 * signed-out visitors, or gated workspaces once auth resolves (`withWorkspaceDestinations`).
 */
export function LevelPathView({ model, courseId }: { model: LevelListModel; courseId: CourseId }) {
  const { completed, signedIn, toggleLesson, setLessonsCompleted } = useLessonCompletion()
  const isPython = courseId === "python"
  const basePath = trackPath(courseId)
  const courseLabel = LEARN_COURSE_LABEL[courseId]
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
    <LearnStudyShell
      courseId={courseId}
      layoutMode="page"
      wideCenter
      breadcrumb={[
        { label: "Learn", href: LEARN_HUB_PATH },
        { label: courseLabel, href: basePath },
        { label: `Level ${model.id}` },
      ]}
      topRightSlot={
        <Link
          href={basePath}
          className="text-muted-foreground hover:text-foreground hidden shrink-0 text-xs font-medium transition-colors sm:inline"
        >
          All levels
        </Link>
      }
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[260px_1fr] lg:gap-10">
        <LevelSummaryRail
          eyebrow={`Level ${model.id}`}
          title={model.title}
          tagline={model.tagline}
          path={path}
          showProgress={showProgress}
        />

        <div className="min-w-0">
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
                  <section key={section.id} id={section.id} className="scroll-mt-16">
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
                          className="border-border bg-background text-muted-foreground hover:border-accent/50 hover:text-foreground focus-visible:ring-accent/50 inline-flex h-7 cursor-pointer items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
                        >
                          {moduleComplete ? "Reset module" : "Mark known"}
                        </button>
                        <span
                          className={cn(
                            "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums",
                            showProgress && section.status === "complete"
                              ? "border-success/40 bg-success/10 text-success"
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
        </div>
      </div>
    </LearnStudyShell>
  )
}
