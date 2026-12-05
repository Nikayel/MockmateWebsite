import Link from "next/link"
import { scenarios } from "@/lib/scenarios"
import type { DifficultyLevel, SystemDesignScenario } from "@/lib/scenarios/types"

/** Presentation order only. Registry order breaks ties, so the ramp is stable across builds. */
const DIFFICULTY_RANK: Record<DifficultyLevel, number> = { easy: 0, medium: 1, hard: 2 }

/**
 * `scenario` alone is ignored by the interview page; `useSessionReopen` only takes over the route
 * when `practice=true` or `roadmap=true` rides along (app/interview/_hooks/useSessionReopen.ts:374).
 */
export function systemDesignDrillPath(scenarioId: string): string {
  return `/interview?scenario=${scenarioId}&practice=true`
}

/** Every system-design scenario in the registry, ordered easy to hard. */
export function listSystemDesignDrills(): SystemDesignScenario[] {
  return scenarios
    .filter((scenario): scenario is SystemDesignScenario => scenario.type === "system-design")
    .sort((a, b) => DIFFICULTY_RANK[a.difficulty] - DIFFICULTY_RANK[b.difficulty])
}

/**
 * Typographic drill bank on `/learn/system-design`. Matches the Book Syllabus above with hairline
 * list rows instead of bordered cards or pill badges, while keeping every scenario derived from
 * the registry and reachable via `?practice=true`.
 */
export function SystemDesignDrills() {
  const drills = listSystemDesignDrills()
  if (drills.length === 0) return null

  return (
    <section
      id="drills"
      aria-labelledby="drills-heading"
      className="border-border mt-16 scroll-mt-20 border-t pt-10"
    >
      <div className="mb-6">
        <h2
          id="drills-heading"
          className="text-foreground text-[15px] font-semibold tracking-tight"
        >
          Timed interview drills
        </h2>
        <p className="text-muted-foreground mt-1.5 text-sm leading-relaxed text-pretty">
          {drills.length} open-ended rounds with an AI interviewer who probes your design and scores
          it when you finish. Still being tuned to match real staff loops.
        </p>
      </div>

      <ul className="border-border divide-border divide-y border-t border-b">
        {drills.map((drill) => (
          <li key={drill.id}>
            <Link
              href={systemDesignDrillPath(drill.id)}
              aria-label={`${drill.title}. ${drill.difficulty} drill, about ${drill.estimatedTime} minutes.`}
              className="hover:bg-muted/50 focus-visible:ring-foreground group flex items-baseline justify-between gap-4 px-1.5 py-3.5 transition-colors focus-visible:ring-2 focus-visible:outline-none"
            >
              <div className="min-w-0 flex-1">
                <h3 className="text-foreground text-sm font-medium text-balance group-hover:underline group-hover:underline-offset-4">
                  {drill.title}
                </h3>
                <p className="text-muted-foreground mt-0.5 text-xs leading-relaxed text-pretty">
                  {drill.description}
                </p>
              </div>
              <span className="text-muted-foreground shrink-0 font-mono text-xs capitalize tabular-nums">
                {drill.difficulty} · {drill.estimatedTime} min →
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
