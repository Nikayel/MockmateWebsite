import Link from "next/link"
import { ArrowRight, BookOpen, Check, Clock, Layers, Sparkles } from "lucide-react"
import type { PathLevelSummary } from "@/lib/tutorials/level-path"
import {
  LEVEL_PREREQUISITES,
  appendTrackParam,
  type LeanSearchLesson,
  type SystemDesignTrack,
} from "@/lib/tutorials/system-design/tracks"
import { lessonWorkspacePath, publicLessonPath } from "@/lib/tutorials/lesson-routes"

/** Topic chips are a taste of the level, not an index. Beyond this they wrap into a wall. */
const MAX_CHIPS = 8

function levelTopics(level: PathLevelSummary): string[] {
  const seen = new Set<string>()
  for (const lesson of level.lessons) {
    for (const skill of lesson.skills) seen.add(skill)
  }
  return Array.from(seen).slice(0, MAX_CHIPS)
}

export function SystemDesignLevelPreview({
  level,
  href,
  completedCount = 0,
  track,
  trackLessons = [],
  completed,
  signedIn = false,
}: {
  level: PathLevelSummary
  /** Where the CTA goes: the level's first unfinished lesson, resolved by the parent. */
  href: string
  completedCount?: number
  track?: SystemDesignTrack
  /** When a curated lesson track (like Intern Essentials) is active, list its lessons in this level. */
  trackLessons?: LeanSearchLesson[]
  completed?: ReadonlySet<string>
  signedIn?: boolean
}) {
  const showCuratedTrackList = Boolean(track?.lessonIds && trackLessons.length > 0)
  const lessonCount = showCuratedTrackList ? trackLessons.length : level.lessons.length
  const effectiveCompleted = showCuratedTrackList
    ? trackLessons.filter((l) => Boolean(completed?.has(l.id))).length
    : completedCount
  const displayHours = showCuratedTrackList
    ? Math.max(
        0.5,
        Math.round((trackLessons.reduce((sum, l) => sum + l.estimatedMinutes, 0) / 60) * 2) / 2
      )
    : level.estimatedHours
  const topics = levelTopics(level)
  const prereqs = LEVEL_PREREQUISITES[level.id] ?? []

  const isDone = lessonCount > 0 && effectiveCompleted >= lessonCount
  const inProgress = effectiveCompleted > 0 && !isDone
  const ctaLabel = isDone
    ? `Review Level ${level.id}`
    : inProgress
      ? `Continue Level ${level.id}`
      : `Start Level ${level.id}`

  return (
    <div className="border-border bg-card/70 flex flex-col gap-4 rounded-2xl border p-5 shadow-sm backdrop-blur-sm lg:max-h-[calc(100dvh-7rem)]">
      <div className="shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-accent-strong text-xs font-semibold tracking-wide uppercase">
            Level {level.id}
          </p>
          {prereqs.length > 0 && (
            <span className="border-border bg-muted/50 text-muted-foreground rounded-full border px-2 py-0.5 text-[11px] font-medium">
              Builds on {prereqs.map((id) => `L${id}`).join(", ")}
            </span>
          )}
        </div>
        <p className="text-foreground mt-1 text-lg font-semibold text-balance">{level.title}</p>
        <p className="text-muted-foreground mt-1 text-sm text-pretty">{level.tagline}</p>
      </div>

      {showCuratedTrackList ? (
        <div className="border-border bg-card flex min-h-0 flex-col overflow-hidden rounded-xl border">
          <div className="border-border bg-accent/[0.06] flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
            <span className="text-accent-strong inline-flex items-center gap-1.5 text-xs font-semibold">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {track!.label} picks ({trackLessons.length})
            </span>
            <span className="text-muted-foreground text-[11px]">Bite-sized focus</span>
          </div>
          <ol className="divide-border min-h-0 divide-y overflow-y-auto">
            {trackLessons.map((lesson) => {
              const done = Boolean(completed?.has(lesson.id))
              const baseHref = signedIn
                ? lessonWorkspacePath("system-design", lesson.levelSlug, lesson.id)
                : publicLessonPath("system-design", lesson.levelSlug, lesson.id)
              const lessonHref = track ? appendTrackParam(baseHref, track.id) : baseHref
              return (
                <li key={lesson.id}>
                  <Link
                    href={lessonHref}
                    className="hover:bg-accent/[0.04] focus-visible:ring-accent/50 flex items-start gap-2.5 px-3 py-2 text-xs transition-colors focus-visible:ring-2 focus-visible:outline-none"
                  >
                    <span
                      className={[
                        "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full",
                        done ? "bg-accent-strong text-accent-foreground" : "border-border border",
                      ].join(" ")}
                      aria-hidden="true"
                    >
                      {done && <Check className="h-2.5 w-2.5" />}
                    </span>
                    <span className="text-foreground min-w-0 flex-1 leading-snug font-medium text-pretty">
                      {lesson.title}
                    </span>
                    <span className="text-muted-foreground mt-0.5 shrink-0 tabular-nums">
                      {lesson.estimatedMinutes}m
                    </span>
                  </Link>
                </li>
              )
            })}
          </ol>
        </div>
      ) : (
        level.modules.length > 0 && (
          <div className="border-border bg-card flex min-h-0 flex-col overflow-hidden rounded-xl border">
            <div className="border-border bg-muted/40 flex shrink-0 items-center justify-between gap-2 border-b px-3 py-2">
              <span className="text-foreground text-xs font-semibold">Module outline</span>
              <span className="text-muted-foreground font-mono text-[11px]">{level.slug}</span>
            </div>
            <ol className="divide-border min-h-0 divide-y overflow-y-auto">
              {level.modules.map((mod, i) => (
                <li
                  key={mod.id}
                  className="flex items-baseline gap-3 px-3 py-2 text-sm first:pt-2.5 last:pb-2.5"
                >
                  <span
                    className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums"
                    aria-hidden="true"
                  >
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <span className="text-foreground min-w-0 flex-1 text-pretty">{mod.title}</span>
                  <span className="text-muted-foreground shrink-0 text-xs tabular-nums">
                    {mod.lessonCount}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )
      )}

      {topics.length > 0 && (
        <div className="flex shrink-0 flex-wrap gap-1.5">
          {topics.map((topic) => (
            <span
              key={topic}
              className="border-border text-muted-foreground bg-muted/40 rounded-full border px-2 py-0.5 font-mono text-xs"
            >
              {topic}
            </span>
          ))}
        </div>
      )}

      <dl className="text-muted-foreground flex shrink-0 flex-wrap gap-x-5 gap-y-2 text-xs">
        <div className="flex items-center gap-1.5">
          <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
          <dt className="sr-only">Lessons</dt>
          <dd>
            {inProgress || isDone ? (
              <span className="text-accent-strong font-medium">
                {effectiveCompleted}/{lessonCount} done
              </span>
            ) : (
              `${lessonCount} ${lessonCount === 1 ? "lesson" : "lessons"}`
            )}
          </dd>
        </div>
        <div className="flex items-center gap-1.5">
          <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          <dt className="sr-only">Modules</dt>
          <dd>
            {level.modules.length} {level.modules.length === 1 ? "module" : "modules"}
          </dd>
        </div>
        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          <dt className="sr-only">Estimated time</dt>
          <dd>~{displayHours}h</dd>
        </div>
      </dl>

      <Link
        href={href}
        className="bg-accent-strong text-accent-foreground hover:bg-accent/90 focus-visible:ring-accent/50 group inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        {ctaLabel}
        <ArrowRight
          className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
          aria-hidden="true"
        />
      </Link>
    </div>
  )
}
