"use client"

import { useEffect } from "react"
import type { EntryPhase } from "@/lib/tutorials/entry-phase"
import type { LeanTutorialLevel, LessonNavModel } from "@/lib/tutorials/level-path"
import { rememberLevel } from "@/lib/tutorials/level-preference"
import type {
  LessonSection,
  PythonExercise,
  PythonLesson,
  PythonLevelId,
} from "@/lib/tutorials/types"
import { CodeLessonPlayer, type CodeLessonCourse } from "./CodeLessonPlayer"
import { ExerciseRunner } from "./ExerciseRunner"
import { WorkspaceExerciseRunner } from "./WorkspaceExerciseRunner"

/** The Python course on the shared {@link CodeLessonPlayer}. */
const PYTHON_COURSE: CodeLessonCourse<PythonExercise> = {
  courseId: "python",
  titleSuffix: "Learn Python",
  railStorageKey: "cs_py_rail",
  finished: { href: "/practice", label: "Start practicing" },
  renderRunner: (exercise, ctx) =>
    exercise.executionMode === "workspace" && exercise.workspace ? (
      <WorkspaceExerciseRunner
        exercise={exercise}
        workspace={exercise.workspace}
        brief={ctx.brief}
        onPass={ctx.onPass}
        section={ctx.section}
        persistedState={ctx.workspaceState}
        onPersistState={ctx.onPersistWorkspaceState}
      />
    ) : (
      <ExerciseRunner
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

export interface LessonPlayerProps {
  lesson: PythonLesson
  level: LeanTutorialLevel<PythonLevelId>
  nav: LessonNavModel<PythonLevelId>
  onSectionComplete?: (section: LessonSection) => void
  /** `?start=apply` from the public reading page: Read is already done. */
  entryPhase?: EntryPhase | null
}

export function LessonPlayer(props: LessonPlayerProps) {
  const levelId = props.level.id
  useEffect(() => {
    rememberLevel(levelId)
  }, [levelId])
  return <CodeLessonPlayer course={PYTHON_COURSE} {...props} />
}
