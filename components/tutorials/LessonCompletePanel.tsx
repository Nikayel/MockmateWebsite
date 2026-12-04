"use client"

import Link from "next/link"
import { ArrowRight, CheckCircle2, Timer } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { LessonNextStep } from "@/lib/tutorials/level-path"
import type { ResolvedRelatedLink } from "@/lib/tutorials/related-concepts"
import type { LessonDrill } from "@/lib/tutorials/system-design/lesson-drills"

/**
 * The end of a lesson, shared by the Python, Data Engineering and System Design players.
 *
 * One primary action, always "keep going": the next lesson, or the next level. Everything else
 * (the roadmap, a timed drill, related concepts) is visibly secondary. The old per-track blocks
 * stacked a success banner, a level card, a drill card and a links card at similar weight, so the
 * moment of highest momentum came with no clear next step.
 */
export interface LessonCompletePanelProps {
  nextStep: LessonNextStep
  levelTitle: string
  /** Workspace URL for a lesson (System Design threads its `?track=` through this). */
  lessonHref: (levelSlug: string, lessonId: string) => string
  roadmapHref: string
  /** Where the primary action goes once the whole course is done. */
  finished: { href: string; label: string }
  /** One line under the heading. Code tracks use it for the spaced-review nudge. */
  note?: string
  drill?: LessonDrill | null
  relatedLinks?: ResolvedRelatedLink[]
}

export function LessonCompletePanel({
  nextStep,
  levelTitle,
  lessonHref,
  roadmapHref,
  finished,
  note,
  drill = null,
  relatedLinks = [],
}: LessonCompletePanelProps) {
  const primary =
    nextStep.kind === "lesson"
      ? { href: lessonHref(nextStep.slug, nextStep.id), label: `Next lesson: ${nextStep.title}` }
      : nextStep.kind === "level-complete"
        ? { href: lessonHref(nextStep.slug, nextStep.id), label: `Start Level ${nextStep.levelId}` }
        : finished

  const heading =
    nextStep.kind === "level-complete"
      ? `You finished ${levelTitle}`
      : nextStep.kind === "finished"
        ? "You finished the course"
        : "Lesson complete"

  return (
    <section
      aria-label="Lesson complete"
      className="border-success/40 bg-success/[0.06] flex flex-col gap-4 rounded-xl border p-4 sm:p-5"
    >
      <div>
        <p className="text-foreground inline-flex items-center gap-2 text-base font-semibold">
          <CheckCircle2 className="text-success h-5 w-5" aria-hidden="true" />
          {heading}
        </p>
        {nextStep.kind === "level-complete" && (
          <p className="text-muted-foreground mt-1 text-sm">Next up: {nextStep.levelTitle}.</p>
        )}
        {note && <p className="text-muted-foreground mt-1 text-sm text-pretty">{note}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button asChild className="gap-2">
          <Link href={primary.href}>
            {primary.label}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
        {drill && (
          <Button asChild variant="outline" className="gap-2">
            <Link href={drill.href}>
              <Timer className="h-4 w-4" aria-hidden="true" />
              Timed AI round, {drill.estimatedTime} min
            </Link>
          </Button>
        )}
        <Button asChild variant="ghost" className="text-muted-foreground">
          <Link href={roadmapHref}>Roadmap</Link>
        </Button>
      </div>

      {relatedLinks.length > 0 && (
        <div className="border-border border-t pt-3">
          <p className="text-muted-foreground text-xs font-medium">Related concepts</p>
          <ul className="mt-1.5 flex flex-col gap-1 text-sm">
            {relatedLinks.slice(0, 4).map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className="text-accent-strong inline-flex items-baseline gap-1.5 hover:underline"
                >
                  <span>{item.anchor}</span>
                  {item.crossTrack && (
                    <span className="text-muted-foreground text-xs">({item.courseLabel})</span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}
