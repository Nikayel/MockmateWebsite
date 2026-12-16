import { isPaidTier } from "@/lib/pricing"
import type { SubscriptionTier } from "@/lib/config"

/** How many already-started rounds the limit page offers as free redos. */
export const MAX_REDO_SUGGESTIONS = 4

export interface LimitReachedInput {
  tier: SubscriptionTier
  used: number
  limit: number
  /** Last instant of the current period, as stored on the quota doc. */
  periodEnd: string
  /** Scenario ids started this period, oldest first (append-only ledger). */
  scenariosStarted: string[]
}

export interface LimitReachedView {
  headline: string
  /** "January 1", or null when the stored period end is unreadable. */
  resetDate: string | null
  /** Paid users are never pitched an upgrade they already have. */
  showUpgrade: boolean
  /** Most recent first. Starting one of these again spends nothing. */
  redoScenarioIds: string[]
}

/**
 * Copy and decisions for /limit-reached, kept out of the page so they can be
 * tested. The page itself only fetches and renders.
 */
export function buildLimitReachedView(input: LimitReachedInput): LimitReachedView {
  const end = Date.parse(input.periodEnd)
  // periodEnd is the period's final millisecond, so the reset is the next day.
  const resetDate = Number.isFinite(end)
    ? new Date(end + 1000).toLocaleDateString("en-US", { month: "long", day: "numeric" })
    : null

  return {
    headline: `You've used all ${input.limit} sessions for this period`,
    resetDate,
    showUpgrade: !isPaidTier(input.tier),
    redoScenarioIds: [...new Set(input.scenariosStarted)].reverse().slice(0, MAX_REDO_SUGGESTIONS),
  }
}
