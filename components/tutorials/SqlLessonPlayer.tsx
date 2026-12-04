"use client"

import { useEffect } from "react"
import type { EntryPhase } from "@/lib/tutorials/entry-phase"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { trackPath } from "@/lib/tutorials/lesson-routes"
import type { LessonSection, SqlExercise, SqlLesson } from "@/lib/tutorials/types"
import { prewarmSqlRuntime } from "@/lib/workspace-execution"
import { CodeLessonPlayer, type CodeLessonCourse } from "./CodeLessonPlayer"
import { SqlExerciseRunner } from "./SqlExerciseRunner"
import { WorkspaceExerciseRunner } from "./WorkspaceExerciseRunner"

/** The Data Engineering (SQL) course on the shared {@link CodeLessonPlayer}. */
const SQL_COURSE: CodeLessonCourse<SqlExercise> = {
  courseId: "data-engineering",
  titleSuffix: "Learn Data Engineering",
  railStorageKey: "cs_sql_rail",
  demoLanguage: "sql",
  finished: { href: trackPath("system-design"), label: "Explore System Design" },
  renderRunner: (exercise, ctx) =>
    exercise.executionMode === "workspace" && exercise.workspace ? (
      <WorkspaceExerciseRunner
        exercise={exercise}
        workspace={exercise.workspace}
        engine="sql"
        seedSql={exercise.workspace.seedSql}
        brief={ctx.brief}
        onPass={ctx.onPass}
        section={ctx.section}
        persistedState={ctx.workspaceState}
        onPersistState={ctx.onPersistWorkspaceState}
      />
    ) : (
      <SqlExerciseRunner
        exercise={exercise}
        code={ctx.code}
        onCodeChange={ctx.onCodeChange}
        canRevealReference={ctx.canRevealReference}
        brief={ctx.brief}
        onPass={ctx.onPass}
        section={ctx.section}
      />
    ),
}

export interface SqlLessonPlayerProps {
  lesson: SqlLesson
  level: LeanTutorialLevel
  nav: LessonNavModel
  onSectionComplete?: (section: LessonSection) => void
  /** `?start=apply` from the public reading page: Read is already done. */
  entryPhase?: EntryPhase | null
}

export function SqlLessonPlayer(props: SqlLessonPlayerProps) {
  // Start the in-browser SQL engine while the learner reads, so the first Run is not a cold start.
  useEffect(() => {
    prewarmSqlRuntime()
  }, [])
  return <CodeLessonPlayer course={SQL_COURSE} {...props} />
}
