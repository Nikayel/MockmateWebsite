/**
 * Curated rounds; language variants inherit their question's placement and label. Chosen by
 * finish rate (2026-12-07): the previous picks, cache cleanup and the rate limiter, were the
 * rounds people most often started and never finished.
 */
export const FEATURED_DEBUGGING_SCENARIO_IDS = [
  "stripe-webhook-idempotency",
  "bugfix-search-race",
] as const

export const STARTER_SCENARIO_ID = "bugfix-onboarding"

type DiscoveryScenario = { id: string; variantGroup?: string }

/**
 * The warm-up leads, then the curated rounds, then everything else in catalog order. A first-time
 * visitor reads the top card as "start here", so the gentlest round goes there; the featured
 * rounds follow for anyone who skips the warm-up.
 */
function discoveryRank(scenario: DiscoveryScenario): number {
  if (scenario.id === STARTER_SCENARIO_ID) return 0
  const questionId = scenario.variantGroup ?? scenario.id
  const featuredIndex = FEATURED_DEBUGGING_SCENARIO_IDS.findIndex((id) => id === questionId)
  if (featuredIndex >= 0) return featuredIndex + 1
  return FEATURED_DEBUGGING_SCENARIO_IDS.length + 1
}

function isFeatured(scenario: DiscoveryScenario): boolean {
  const questionId = scenario.variantGroup ?? scenario.id
  return FEATURED_DEBUGGING_SCENARIO_IDS.some((id) => id === questionId)
}

export function getScenarioDiscoveryLabel(
  scenario: DiscoveryScenario,
  completed: boolean
): string | null {
  if (isFeatured(scenario)) return "Featured"
  if (completed) return null
  if (scenario.id === STARTER_SCENARIO_ID) return "Start here"
  return null
}

/** Copy before sorting; retain catalog order among every other filtered result. */
export function prioritizeDebuggingScenarios<T extends DiscoveryScenario>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => discoveryRank(a) - discoveryRank(b))
}

const DIFFICULTY_ORDER = { easy: 0, medium: 1, hard: 2 } as const

/**
 * DSA problems easiest first, catalog order within a difficulty. The catalog order put three Hard
 * problems at the top of "All problems", which is the first thing a newcomer saw.
 */
export function sortByDifficulty<T extends { difficulty: keyof typeof DIFFICULTY_ORDER }>(
  list: readonly T[]
): T[] {
  return [...list].sort((a, b) => DIFFICULTY_ORDER[a.difficulty] - DIFFICULTY_ORDER[b.difficulty])
}
