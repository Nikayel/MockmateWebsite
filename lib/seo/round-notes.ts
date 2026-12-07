/**
 * A short, hand-written note per public round: what kind of system it is and what the round
 * practices. It gives each page text of its own beyond the shared template.
 *
 * Rules: describe the system and the investigation, never the cause or the fix. The sealing test
 * checks these notes against every sealed answer, like any other public round field.
 */
export const ROUND_NOTES: Readonly<Record<string, string>> = {
  "bugfix-onboarding":
    "A short warm-up built on a finance review queue, where a wrong match costs real money. It is a good first round if you have never debugged with an interviewer listening: the code is small, so the round is about narrating what you check and why before you touch anything.",
  "bugfix-rate-limiter-error-handling":
    "Rate limiters sit in front of every public API, and how they behave when their own storage is down is a classic design question. This round asks you to reason about failure modes as well as the happy path, and to explain which way the gateway should fail and who needs to hear about it.",
  "bugfix-rate-limiter-error-handling-python":
    "The Python version of the rate limiter outage round, with the same gateway and the same incident. Pick it if your interviews run in Python; the questions about failing open versus failing closed, and about which errors reach the caller, are identical.",
  "generic-cache-eviction-mutation":
    "Caches are easy to add and hard to account for. Here an overnight replay disagrees with production metrics in both directions at once, which rules out a single off-by-one and pushes you to compare the report against the input line by line before forming a theory.",
  "bugfix-comment-thread-merge":
    "Collaborative editors keep a local copy of server state and merge updates into it, and small merge mistakes show up as UI that is almost right. The round practices narrowing a bug that only appears for one kind of update while the others sync cleanly.",
  "bugfix-search-race":
    "A support agent acting on the wrong booking is the kind of bug that only shows up under real timing. This round is about asynchronous UI state: reproducing a failure that depends on the order requests finish, and proving your fix holds when they finish in any order.",
  "bugfix-billing-webhook-idempotency":
    "Payment providers deliver webhooks at least once and in no guaranteed order, and billing code has to stay correct anyway. This is one of the longer rounds, with two symptoms that look unrelated, so it rewards separating them, fixing one at a time, and saying which tests cover which.",
  "bugfix-api-rate-limiter-workspace":
    "A limiter that works for steady traffic but leaks under bursts is a common production surprise. The round practices building a reproduction that fires requests together, reading the store's contract closely, and explaining why the sequential tests never caught it.",
  "bugfix-event-aggregation-retries":
    "Moving a queue to at-least-once delivery changes what every consumer has to assume. One account's analytics are inflated while the rest match, so the round is about finding what is different about that account's events and checking your fix against out-of-order batches too.",
  "bugfix-feature-pipeline-nan-workspace":
    "ML feature pipelines fail quietly: the job stops crashing, the scores come out, and they are wrong. This round sits between data engineering and ML, and asks you to compare what the migrated rows look like with what the model contract expects before changing the builder.",
  "bugfix-temperature-alert-regression":
    "A refactor changed how the ops panel computes wait windows, and the alerts now look calmer than reality. The round practices reading a time-series contract, building small streaks by hand to see where the numbers diverge, and checking the edge cases a refactor tends to drop.",
  "bugfix-bookclub-reading-streak-workspace":
    "One of the longest rounds here: a small app with models, services, a cache, and routes, and several user reports to work through in phases. It is closest to a real on-call ticket queue, so it practices triage and keeping each fix scoped as much as finding bugs.",
  "bugfix-agent-checkout-fastapi":
    "An AI coding agent shipped a checkout feature to a FastAPI service and reported that its tests pass. Three tickets arrived the next morning. The round practices working in an unfamiliar codebase of nearly 50 files, reading real tracebacks and production logs, and checking an agent's claims instead of trusting its summary.",
  "bugfix-foundry-usage-rollup":
    "Usage metering is billing, so an overcount means customers pay for compute they did not use. Events arrive on two overlapping streams, and the round practices reasoning about identity and duplicates across sources after a backfill, in JavaScript.",
  "bugfix-maze-navigation":
    "An older maze library gained new cell types and the newer features broke while the original tests still pass. The task gives an order to repair things in, so the round practices working through a layered codebase step by step and keeping public APIs stable as you go.",
  "bugfix-http-client-library":
    "You maintain a small HTTP client you have never seen, with three caller complaints that may share a cause or may not. The round practices tracing calls through someone else's library from its tests, and keeping the public API unchanged while you repair the internals.",
  "datadog-alert-dedup-order":
    "Alert deduplication decides whether on-call sees one incident or two. The feed interleaves several monitors, and the round practices finding the single monitor whose count disagrees with the dashboard and tracing its alerts through the rollup by hand.",
  "datadog-endpoint-latency-peak":
    "A short observability round on peak latency, the number a regression review hinges on. One endpoint reads slower than its own traces, so the work is to pick out that endpoint's rows, compute the peak yourself, and find where the report's arithmetic parts ways with yours.",
  "datadog-metric-window-rollup":
    "Fixed-window rollups drive paging, and a window boundary that is off by one sample can wake someone at 3am. The round practices reading timestamps carefully, deciding which window each sample belongs to, and checking your answer against the dashboard's numbers.",
  "datadog-monitor-empty-series":
    "A monitor that reports OK when it has no data is worse than no monitor at all. This easy round is about the difference between a healthy series and a missing one, and about making the status board say which is which.",
  "generic-log-error-rollup":
    "An easy entry point to the reconciliation format these rounds share: a small script, an input feed, and one number that disagrees with the dashboard. It practices isolating the one service that is wrong and checking how the script decides what counts as an ERROR line.",
  "generic-session-window-count":
    "Sessionization turns raw clicks into visits, and growth decisions rest on that count. One user reads as more sessions than the analytics dashboard, a single boundary click away from looking like a power user, so the round is about inactivity gaps and the clicks right at the edge.",
  "palantir-entity-resolution-merge":
    "Entity resolution groups records that refer to the same real-world thing, and the hard part is deciding when two records only look alike. The round practices checking which records were grouped together and whether they should have been before you trust a count.",
  "palantir-foundry-usage-rollup":
    "A Python usage-metering round where each account's events are delivered on two replica streams for durability. Billing is paused on one account, so the round practices reasoning about what makes two events the same event and reconciling a total against the metering dashboard.",
  "palantir-ontology-link-rollup":
    "A short data-quality round on a graph of typed objects and links. One object type shows fewer active links than the graph explorer, so the work is to find which of that type's links the report drops and to read the feed's contract closely.",
  "palantir-pipeline-order-dependence":
    "Several transform pipelines replay the same shared record feed, and one reports more materialized records than the dashboard. The round practices replaying the feed through one pipeline at a time and proving each count by hand before trusting the report.",
  "stripe-ledger-double-post":
    "Posting jobs turn a day's settlement feed into balances that drive payouts, so a high balance means money leaves too early. The round practices tracing one account's transactions across batches and reconciling the report with the ledger of record.",
  "stripe-payout-batch-mutation":
    "A settlement job groups releasable payouts into per-currency batches, and one merchant is scheduled less than they are owed. One of the harder reconciliation rounds: it practices following one merchant's rows through the grouping code and checking the scheduled total at each step.",
  "stripe-webhook-idempotency":
    "An easy payments round: replay a webhook log into per-merchant balances. One merchant reads lower than their own ledger, so the work is to list that merchant's events by hand, compute the balance yourself, and find where the report parts ways with you.",
  "add-feature-support-ticket-search":
    "A feature round rather than a bug hunt: add filtered, ranked search across the repository, service, and API layers of a small support tool. It practices reading an existing layering before extending it and keeping the current list endpoint unchanged.",
  "add-feature-digest-scheduler":
    "A harder feature round on notification digests, the system that keeps users from getting an email per event. Quiet hours, preferences, unread state, and deduplication all interact, so it practices turning a requirements list into tests before you write the scheduler.",
  "palantir-911-dispatch-build":
    "Build a responder recommender for a dispatch system under several constraints at once: capability, availability, GPS freshness, and ranking. It practices filtering before ranking, handling stale data explicitly, and explaining tradeoffs in a system where the order of results matters.",
  "palantir-ontology-org-build":
    "This round tests how fast you can learn an unfamiliar API. You read a small typed object-and-link API cold, then write three org-chart queries that climb from a filter to multi-hop traversal. It mirrors interviews that hand you a new codebase and watch how you orient.",
}
