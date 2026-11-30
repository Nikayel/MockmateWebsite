/**
 * Public URL slugs for debugging rounds whose scenario id carries a company name. The scenario id
 * stays the same everywhere inside the app (progress, sessions, deep links); only the public page
 * URL changes. Plain JS so next.config.mjs can build the old-URL redirects from the same list.
 *
 * Append only: a slug that has been published must keep redirecting.
 *
 * @type {Readonly<Record<string, string>>}
 */
export const ROUND_SLUG_RENAMES = Object.freeze({
  "datadog-alert-dedup-order": "alert-rollup-dedup-order",
  "datadog-endpoint-latency-peak": "endpoint-latency-peak",
  "datadog-metric-window-rollup": "metric-window-rollup",
  "datadog-monitor-empty-series": "monitor-empty-series",
  "palantir-entity-resolution-merge": "entity-resolution-merge",
  "palantir-foundry-usage-rollup": "compute-usage-rollup",
  "palantir-ontology-link-rollup": "object-link-rollup",
  "palantir-pipeline-order-dependence": "pipeline-order-dependence",
  "palantir-911-dispatch-build": "dispatch-responder-recommender",
  "palantir-ontology-org-build": "org-graph-explorer",
  "stripe-ledger-double-post": "ledger-double-post",
  "stripe-payout-batch-mutation": "payout-batch-mutation",
  "stripe-webhook-idempotency": "webhook-replay-balance",
  "bugfix-foundry-usage-rollup": "compute-usage-replayed-build",
})

/** 308s from each old public URL to its new slug. */
export function roundSlugRedirects() {
  return Object.entries(ROUND_SLUG_RENAMES).map(([id, slug]) => ({
    source: `/rounds/debugging/${id}`,
    destination: `/rounds/debugging/${slug}`,
    permanent: true,
  }))
}
