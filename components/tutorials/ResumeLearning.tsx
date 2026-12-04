"use client"

import { useMemo } from "react"
import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { useCompletedLessons } from "./useCompletedLessons"
import { recallLevel } from "@/lib/tutorials/level-preference"
import { lessonWorkspacePath } from "@/lib/tutorials/lesson-routes"
import type { CourseId, TutorialLevelId } from "@/lib/tutorials/types"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"

/**
 * "Continue where you left off" — a Path-hero island shown only when the learner has real saved
 * progress AND an unfinished lesson left in the track. Deep-links straight into the workspace.
 * Degrades to silent when signed out or once the track is complete.
 */
export function ResumeLearning<TLevelId extends TutorialLevelId = TutorialLevelId>({
  levels,
  courseId = "python",
}: {
  levels: PathLevelSummary<TLevelId>[]
  courseId?: CourseId
}) {
  const completed = useCompletedLessons()

  const target = useMemo(() => {
    if (completed.size === 0) return null
    if (courseId === "python") {
      const levelId = recallLevel()
      if (!levelId) return null
      const level = levels.find((l) => l.id === levelId)
      if (!level) return null
      const next = level.lessons.find((l) => !completed.has(l.id))
      return next ? { levelId: level.id, slug: level.slug, lessonId: next.id } : null
    }
    // For Data Engineering (or other multi-level tracks), resume the first level with at least one
    // unfinished lesson when the user has completed at least one lesson in this course.
    const hasCourseProgress = levels.some((lvl) =>
      lvl.lessons.some((lesson) => completed.has(lesson.id))
    )
    if (!hasCourseProgress) return null
    for (const level of levels) {
      const next = level.lessons.find((l) => !completed.has(l.id))
      if (next) return { levelId: level.id, slug: level.slug, lessonId: next.id }
    }
    return null
  }, [levels, completed, courseId])

  if (!target) return null

  return (
    <div className="mt-6 flex justify-center">
      <Link
        href={lessonWorkspacePath(courseId, target.slug, target.lessonId)}
        className="border-accent/30 bg-accent/10 text-accent-strong hover:bg-accent/15 group inline-flex items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors"
      >
        Continue Level {target.levelId}
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </div>
  )
}
