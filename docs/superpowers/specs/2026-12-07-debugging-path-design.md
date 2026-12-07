# Debugging path

## Why

The debugging track was a grid of 31 equal cards. Filters help someone who knows what they
want; they do not tell a newcomer where to start or what comes next. Session data showed the
hard "Featured" rounds were started and never finished, while finishers of a few specific
rounds usually went on to another.

## What shipped

- **Path is the default debugging view.** Tabs: Path, All rounds (the old grid with filters),
  Guided labs.
- **11 rounds, 3 stages:** Warm up, Debug a service, Production-size, ending on the FastAPI
  agent-checkout round. Order lives in `components/interview/debugging-path.ts`.
- **Up next** is the full scenario card (prerequisites, language choice). The other rounds are
  quiet rows and every one can start at any time.
- **Skip asks for a reason** (five fixed choices). Skips are stored per browser, move the path
  on, never count as done, and can be undone.
- **Featured** now marks the two rounds people finish most.

## How rounds were chosen

1. Usage: starts, finish rate, and whether finishers went on to another round (sessions
   2026-08-31 to 2026-12-07; owner and friend accounts and local test traffic excluded).
2. A bug you would meet at work, over puzzle-like rounds.
3. No near-duplicates: one webhook-idempotency round, one usage rollup, one rate limiter
   (either language counts).

## Assumptions, and how each is guarded

| Assumption | Guard |
|---|---|
| Our difficulty labels match real difficulty | Order came from finish data, not labels; labels shown as-is |
| A path beats the grid | Grid is one tab away; measure share of first-time debuggers who start a second round, before vs after (no A/B: traffic too low) |
| People will say why they skip | One-tap fixed reasons, logged as `debugging_path_round_skipped` |
| We will get the order wrong | One data file, tests that every entry exists, is unique, and ends on the finale |

## Decisions

- Skip reasons are recorded only; they do not reshape the path yet.
- "Done" means feedback was generated, at any score. Guests get credit through browser
  storage because they have no completion list.
- No free-text skip reason in v1, so no user-typed text goes to analytics.

## Events

`debugging_path_viewed`, `debugging_path_round_started` (with `in_order`),
`debugging_path_round_skipped`, `debugging_path_skip_undone`.

## Open

- A "Next on your path" button on the feedback report.
- Revisit the order once there are 30+ path starts.
