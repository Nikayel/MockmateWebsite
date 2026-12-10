/**
 * The debugging path: one recommended order through the practice rounds, easiest first, ending on
 * the largest round. Everything here is a guess about what helps, so it is kept in one place:
 * reordering is an edit to DEBUGGING_PATH_STAGES, and skips are recorded (never acted on) so the
 * order can be revised from what people actually do.
 *
 * Chosen 2026-12-07 from real sessions (finish rate, and whether finishers went on to another
 * round), then filtered for bugs you would meet at work. Near-duplicates are left to "All rounds":
 * the second webhook-idempotency round, the second usage rollup, and the JavaScript rate limiter
 * (its Python twin is on the path and either language counts).
 */

export interface DebuggingPathStage {
  id: string
  title: string
  blurb: string
  /** Scenario ids. A language twin counts as the same round (see pathKey). */
  roundIds: readonly string[]
}

export const DEBUGGING_PATH_STAGES: readonly DebuggingPathStage[] = [
  {
    id: "warm-up",
    title: "Warm up",
    blurb: "Small codebases, one bug each. Read before you edit, then prove the fix.",
    roundIds: [
      "bugfix-onboarding",
      "generic-log-error-rollup",
      "datadog-endpoint-latency-peak",
      "stripe-webhook-idempotency",
    ],
  },
  {
    id: "services",
    title: "Debug a service",
    blurb: "Bigger services where the bug hides in a race, a retry, a time window, or bad data.",
    roundIds: [
      "bugfix-search-race",
      "bugfix-rate-limiter-error-handling-python",
      "generic-session-window-count",
      "bugfix-feature-pipeline-nan-workspace",
    ],
  },
  {
    id: "production",
    title: "Production-size",
    blurb: "Longer rounds with more moving parts, ending in a FastAPI service an AI agent broke.",
    roundIds: [
      "bugfix-event-aggregation-retries",
      "datadog-alert-dedup-order",
      "bugfix-agent-checkout-fastapi",
    ],
  },
]

/**
 * Where a new account goes after the welcome screens: the debugging path, told to start its next
 * round on its own. "Next" rather than a fixed id, so someone who finished the warm-up as a guest
 * before signing up lands on round 2 instead of repeating round 1.
 */
export const PATH_START_PARAM = "start"
export const FIRST_ROUND_HREF = `/interview?track=debugging&${PATH_START_PARAM}=next`

export function requestsPathAutoStart(
  params: { get(name: string): string | null } | null | undefined
): boolean {
  return params?.get(PATH_START_PARAM) === "next"
}

export const SKIP_REASONS = [
  { id: "already-comfortable", label: "I'm already comfortable with this" },
  { id: "not-my-language", label: "It's not in my language" },
  { id: "not-relevant", label: "Not relevant to my interview" },
  { id: "too-long", label: "Too long for today" },
  { id: "other", label: "Something else" },
] as const

export type SkipReasonId = (typeof SKIP_REASONS)[number]["id"]

export function isSkipReason(value: unknown): value is SkipReasonId {
  return SKIP_REASONS.some((reason) => reason.id === value)
}

export function skipReasonLabel(id: SkipReasonId): string {
  return SKIP_REASONS.find((reason) => reason.id === id)?.label ?? id
}

type PathScenario = { id: string; variantGroup?: string }

/** Language twins share a key, so finishing either one completes the round. */
export function pathKey(scenario: PathScenario): string {
  return scenario.variantGroup ?? scenario.id
}

export type PathNodeStatus = "done" | "next" | "skipped" | "open"

export interface PathNode<T extends PathScenario> {
  scenario: T
  /** 1-based place on the whole path. */
  position: number
  status: PathNodeStatus
  skipReason?: SkipReasonId
}

export interface DebuggingPathModel<T extends PathScenario> {
  stages: { stage: DebuggingPathStage; nodes: PathNode<T>[]; done: number }[]
  next: PathNode<T> | null
  done: number
  total: number
}

/**
 * Overlay one viewer's progress on the path. `doneKeys` holds pathKeys or raw scenario ids; skips
 * are keyed by pathKey. The next round is the first one neither finished nor skipped, so a skip
 * moves the path on without pretending the round was done.
 */
export function computeDebuggingPath<T extends PathScenario>(
  catalog: readonly T[],
  doneKeys: ReadonlySet<string>,
  skips: Readonly<Record<string, SkipReasonId>>
): DebuggingPathModel<T> {
  const byId = new Map(catalog.map((scenario) => [scenario.id, scenario]))
  const isDone = (scenario: T) => doneKeys.has(pathKey(scenario)) || doneKeys.has(scenario.id)
  let position = 0
  let next: PathNode<T> | null = null

  const stages = DEBUGGING_PATH_STAGES.map((stage) => {
    const nodes: PathNode<T>[] = []
    for (const id of stage.roundIds) {
      const scenario = byId.get(id)
      if (!scenario) continue
      position += 1
      const skipReason = skips[pathKey(scenario)]
      let status: PathNodeStatus = isDone(scenario) ? "done" : skipReason ? "skipped" : "open"
      if (status === "open" && !next) status = "next"
      const node: PathNode<T> = { scenario, position, status, skipReason }
      if (status === "next") next = node
      nodes.push(node)
    }
    return { stage, nodes, done: nodes.filter((node) => node.status === "done").length }
  })

  const total = stages.reduce((sum, { nodes }) => sum + nodes.length, 0)
  const done = stages.reduce((sum, { done: stageDone }) => sum + stageDone, 0)
  return { stages, next, done, total }
}

/** Where a scenario sits on the path (its language twins included), or null when it is not on it. */
export function pathPositionOf<T extends PathScenario>(
  scenario: PathScenario,
  catalog: readonly T[]
): number | null {
  const byId = new Map(catalog.map((entry) => [entry.id, entry]))
  const key = pathKey(scenario)
  let position = 0
  for (const stage of DEBUGGING_PATH_STAGES) {
    for (const id of stage.roundIds) {
      const entry = byId.get(id)
      if (!entry) continue
      position += 1
      if (pathKey(entry) === key) return position
    }
  }
  return null
}
