import { BookOpen, Clock, PenLine } from "lucide-react"
import type { DifficultyLevel } from "@/lib/scenarios/types"
import { estimateLessonReadMinutes } from "@/lib/tutorials/teach-segments"
import type { TutorialLesson } from "@/lib/tutorials/types"

/**
 * The lesson's identity header at the top of the workspace center column.
 * Supports `compact` mode during the Apply/Design/Practice phases so the editor or design
 * workspace stays above the fold on 768px laptop viewports, and optional split read/design time
 * for bite-sized clarity.
 */
const DIFFICULTY_CLASS: Record<DifficultyLevel, string> = {
  easy: "border-success/30 text-success",
  medium: "border-warning/30 text-warning",
  hard: "border-destructive/30 text-destructive",
}

export function LessonHeader({
  lesson,
  compact = false,
  splitReadDesign = false,
  quiet = false,
  levelLabel,
}: {
  lesson: TutorialLesson<unknown>
  /** Compact single-row chrome during exercise phases to maximize vertical editor room. */
  compact?: boolean
  /** Show honest split read + design minutes instead of one large monolithic total. */
  splitReadDesign?: boolean
  /** Minimal book-style header: plain mono metadata, zero difficulty/skill pill wall. */
  quiet?: boolean
  /** Optional level label shown in the quiet mono kicker (e.g. `"Level 3"`). */
  levelLabel?: string
}) {
  const readMinutes = splitReadDesign ? estimateLessonReadMinutes(lesson.teach.markdown) : null
  const designMinutes =
    readMinutes !== null ? Math.max(5, lesson.estimatedMinutes - readMinutes) : null

  if (quiet) {
    if (compact) {
      return (
        <header className="border-border mb-5 flex flex-wrap items-baseline justify-between gap-2 border-b pb-3">
          <h1 className="text-foreground min-w-0 text-lg font-semibold tracking-tight text-balance">
            {lesson.title}
          </h1>
          <span className="text-muted-foreground font-mono text-xs tabular-nums">
            {levelLabel ? `${levelLabel} · ` : ""}
            {lesson.estimatedMinutes} min
          </span>
        </header>
      )
    }
    return (
      <header className="mb-8">
        <p className="text-muted-foreground mb-2 font-mono text-xs tabular-nums">
          {levelLabel ? `${levelLabel} · ` : ""}
          {lesson.estimatedMinutes} min
        </p>
        <h1 className="text-foreground text-2xl leading-tight font-semibold tracking-tight text-balance sm:text-[1.85rem]">
          {lesson.title}
        </h1>
        <p className="text-muted-foreground mt-3 text-[15px] leading-relaxed text-pretty">
          {lesson.summary}
        </p>
      </header>
    )
  }

  if (compact) {
    return (
      <header className="border-border mb-4 flex flex-wrap items-center justify-between gap-2 border-b pb-3">
        <h1 className="text-foreground min-w-0 text-lg font-semibold tracking-tight text-balance">
          {lesson.title}
        </h1>
        <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
          <span
            className={[
              "rounded-full border px-2 py-0.5 font-medium capitalize",
              DIFFICULTY_CLASS[lesson.difficulty],
            ].join(" ")}
          >
            {lesson.difficulty}
          </span>
          {readMinutes !== null && designMinutes !== null ? (
            <span className="inline-flex items-center gap-1">
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />~{designMinutes}m design
            </span>
          ) : (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {lesson.estimatedMinutes} min
            </span>
          )}
        </div>
      </header>
    )
  }

  return (
    <header className="border-border mb-6 border-b pb-5">
      <h1 className="text-foreground text-2xl font-semibold tracking-tight text-balance">
        {lesson.title}
      </h1>
      <p className="text-muted-foreground mt-1.5 text-pretty">{lesson.summary}</p>

      <div className="text-muted-foreground mt-3 flex flex-wrap items-center gap-2 text-xs">
        <span
          className={[
            "rounded-full border px-2 py-0.5 font-medium capitalize",
            DIFFICULTY_CLASS[lesson.difficulty],
          ].join(" ")}
        >
          {lesson.difficulty}
        </span>
        {readMinutes !== null && designMinutes !== null ? (
          <>
            <span className="inline-flex items-center gap-1">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />~{readMinutes}m read
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1">
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />~{designMinutes}m design
            </span>
          </>
        ) : (
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {lesson.estimatedMinutes} min
          </span>
        )}
        {lesson.skills.map((skill) => (
          <span
            key={skill}
            className="border-border bg-muted/40 rounded-full border px-2 py-0.5 font-mono"
          >
            {skill}
          </span>
        ))}
      </div>
    </header>
  )
}
