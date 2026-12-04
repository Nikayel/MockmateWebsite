import Link from "next/link"
import { ArrowRight, Check, ChevronRight } from "lucide-react"
import { cn } from "@/lib/utils"
import type { DifficultyLevel } from "@/lib/scenarios/types"
import type { LessonPathNode } from "@/lib/tutorials/level-path"

/**
 * Difficulty dot color — easy=green, medium=amber, hard=red. A filled dot carries no text,
 * so the 500 shades stay: their job is hue separation, and amber sits 48deg off rose.
 */
const DIFFICULTY_DOT: Record<DifficultyLevel, string> = {
  easy: "bg-success",
  medium: "bg-warning",
  hard: "bg-destructive",
}
/**
 * The label beside the dot IS text, so it needs contrast. The 700 shades measured
 * 4.4-5.0:1 on the light card — amber-700 the weakest at 4.41:1 over the tint, under the
 * 4.5:1 AA bar. The 800 shades clear 6.6:1+ and match LessonHeader's badge, so the same
 * difficulty reads the same in both places.
 */
const DIFFICULTY_LABEL: Record<DifficultyLevel, string> = {
  easy: "text-success",
  medium: "text-warning",
  hard: "text-destructive",
}

/** The leading status indicator — a real, four-state affordance, not a decorative circle. */
function StatusIndicator({ status }: { status: LessonPathNode["status"] }) {
  if (status === "done") {
    return (
      <span className="bg-accent-strong text-accent-foreground flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
        <Check className="h-4 w-4" aria-hidden="true" />
      </span>
    )
  }
  if (status === "current") {
    return (
      <span className="relative flex h-7 w-7 shrink-0 items-center justify-center">
        {/* Pulsing halo — one of the screen's two intentional motions; stilled under reduced-motion. */}
        <span className="bg-accent/25 absolute inline-flex h-full w-full animate-ping rounded-full motion-reduce:hidden" />
        <span className="border-accent bg-accent/10 relative h-7 w-7 rounded-full border-2" />
      </span>
    )
  }
  // open
  return (
    <span className="border-border h-7 w-7 shrink-0 rounded-full border-2" aria-hidden="true" />
  )
}

/**
 * One lesson in the level's path grid. Renders one of three meaningful states (done / current /
 * open) and is always a navigable `<Link>` — there is no gating. The `current` card is the Continue
 * target: highlighted, badged "Up next", with a Start CTA.
 *
 * `node.href` arrives already resolved: `LevelPathView` picks the public reading page or the gated
 * workspace once, for the whole level, from auth state. This card must not make that choice itself,
 * or two lessons on the same screen could point at different halves of the product.
 */
export function LessonPathCard({
  node,
  onToggleDone,
}: {
  node: LessonPathNode
  /** Optional 1-click completion toggle rendered as a sibling button (never nested inside `<Link>`). */
  onToggleDone?: () => void
}) {
  const { item, index, status, href } = node
  const isCurrent = status === "current"
  const isDone = status === "done"

  const cardClass = cn(
    "group relative flex h-full flex-col rounded-xl border p-4 transition-all",
    "hover:border-accent/50 hover:-translate-y-0.5 hover:shadow-md",
    isCurrent
      ? "border-accent bg-accent/[0.06] shadow-accent/20 shadow-md"
      : isDone
        ? "border-emerald-600/35 bg-emerald-500/[0.03] dark:border-emerald-400/30"
        : "border-border bg-card"
  )

  return (
    <div className="group/card relative h-full">
      <Link href={href} className={cardClass} aria-current={isCurrent ? "step" : undefined}>
        <div className={cn("mb-2 flex items-center justify-between gap-2", onToggleDone && "pr-8")}>
          <span className="text-muted-foreground text-xs font-semibold tracking-wide uppercase tabular-nums">
            Lesson {String(index).padStart(2, "0")}
          </span>
          {/*
            "Up next" marks the current step, which is the accent's job — the card it sits on
            is already clay (border-accent / bg-accent/[0.06]) for that exact reason. It was
            amber, so one affordance announced itself in two unrelated colours and the pill
            read as a warning about the lesson rather than a pointer to it.
          */}
          {isCurrent && (
            <span className="border-accent/40 bg-accent/10 text-accent-strong rounded-full border px-2 py-0.5 text-xs font-semibold tracking-wide uppercase">
              Up next
            </span>
          )}
        </div>

        <div className="flex items-start gap-2.5">
          <StatusIndicator status={status} />
          <h3
            className={cn(
              "min-w-0 flex-1 pt-0.5 text-sm leading-snug font-semibold",
              isDone ? "text-muted-foreground" : "text-foreground"
            )}
          >
            {item.title}
          </h3>
        </div>

        <p className="text-muted-foreground mt-2 line-clamp-2 text-xs leading-relaxed">
          {item.summary}
        </p>

        <div className="mt-auto flex items-center justify-between gap-2 pt-3">
          <span className="text-muted-foreground inline-flex items-center gap-1.5 text-xs">
            <span
              className={cn("h-1.5 w-1.5 rounded-full", DIFFICULTY_DOT[item.difficulty])}
              aria-hidden="true"
            />
            <span className={cn("font-medium capitalize", DIFFICULTY_LABEL[item.difficulty])}>
              {item.difficulty}
            </span>
            <span aria-hidden="true">·</span>
            {item.estimatedMinutes} min
          </span>

          {isCurrent ? (
            <span className="text-accent-strong inline-flex items-center gap-0.5 text-xs font-semibold">
              Start
              <ArrowRight
                className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
                aria-hidden="true"
              />
            </span>
          ) : isDone ? (
            <span className="text-muted-foreground group-hover:text-foreground text-xs font-medium transition-colors">
              Review
            </span>
          ) : (
            <ChevronRight
              className="text-muted-foreground group-hover:text-foreground h-4 w-4 transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          )}
        </div>
      </Link>

      {onToggleDone && (
        <button
          type="button"
          onClick={onToggleDone}
          aria-pressed={isDone}
          aria-label={isDone ? `Unmark ${item.title} done` : `Mark ${item.title} done`}
          title={isDone ? "Unmark lesson" : "Mark lesson done"}
          className={cn(
            "border-border bg-background focus-visible:ring-accent/50 absolute top-3 right-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border transition-all focus-visible:ring-2 focus-visible:outline-none",
            isDone
              ? "border-emerald-600 bg-emerald-600 text-white opacity-100 dark:border-emerald-500 dark:bg-emerald-500 dark:text-zinc-950"
              : "text-muted-foreground opacity-0 group-focus-within/card:opacity-100 group-hover/card:opacity-100 hover:border-emerald-600 hover:text-emerald-700 dark:hover:text-emerald-400 [@media(hover:none)]:opacity-100"
          )}
        >
          <Check className="h-3.5 w-3.5" strokeWidth={2.6} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
