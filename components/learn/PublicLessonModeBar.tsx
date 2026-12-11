"use client"

import Link from "next/link"
import { useAuth } from "@/lib/auth-context"
import { lessonWorkspacePath } from "@/lib/tutorials/lesson-routes"
import type { CourseId } from "@/lib/tutorials/types"

/**
 * Compact `Read | Practice` mode switch rendered in the top bar of public lesson pages.
 * Signed-in learners jump straight into the interactive workspace at the Apply stage;
 * signed-out visitors jump down to the on-page exercise section without hitting an auth wall.
 */
export function PublicLessonModeBar({
  courseId,
  levelSlug,
  lessonId,
}: {
  courseId: CourseId
  levelSlug: string
  lessonId: string
}) {
  const { user } = useAuth()
  const practiceHref = user
    ? lessonWorkspacePath(courseId, levelSlug, lessonId, { start: "apply" })
    : "#apply-exercise"

  return (
    <div
      role="group"
      aria-label="Lesson view"
      className="border-border bg-card inline-flex items-center rounded-md border p-0.5 text-xs"
    >
      <span
        aria-current="true"
        className="bg-accent-strong text-accent-foreground rounded px-2 py-0.5 font-medium"
      >
        Read
      </span>
      <Link
        href={practiceHref}
        className="text-muted-foreground hover:text-foreground focus-visible:ring-accent/50 rounded px-2 py-0.5 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        Practice
      </Link>
    </div>
  )
}
