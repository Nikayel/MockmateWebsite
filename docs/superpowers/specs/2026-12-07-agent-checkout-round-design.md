# Agent checkout round: design

Date: 2026-12-07. Scenario id: `bugfix-agent-checkout-fastapi`.

## Why

A newer interview format drops the candidate into an unfamiliar, realistic codebase, often one
written partly by an AI assistant, and asks them to find what is broken and judge the assistant's
work. CodeSparring's largest debugging round today has about 27 files and no framework. This round
is a 45-50 file FastAPI service where an AI coding agent shipped a feature and left three bugs of
the kind mid-tier models actually make. It is mostly for people preparing for that format, and
secondarily a portfolio piece.

## Goals

- Real FastAPI 0.115 + pydantic 2.7 running in the browser (Pyodide 0.26.4), no server execution.
- Three independent bugs, easy to hard, each with its own ticket, each fixable without the others.
- Console output that reads like a real `pytest` run plus application logs, including tracebacks.
- Mocked external services (inventory, payments, email) with deterministic fault injection.
- Grading that credits each bug separately and finally scores AI collaboration for this round:
  did the candidate verify the agent's claims instead of trusting them.
- Prerequisites listed like every other debugging round.

## Non-goals

- No general package loading for other rounds. One named runtime profile only.
- No real network, database, or threads.
- No change to the landing hero, pricing, or other rounds' scoring.

## Anti-goals

- Calling it FastAPI when it is not. (It is real FastAPI; keep it that way.)
- Bugs that only fail on hidden tests with no visible symptom (unfair), or hidden tests that
  require one specific implementation.
- Theatrical framing, or hints that name the bug in tickets.

## Approaches considered

| | Approach | Outcome |
| --- | --- | --- |
| A | Real FastAPI in Pyodide: self-hosted pure wheels, pydantic from the Pyodide CDN, inline threadpool and ssl shims | **Chosen.** Spike passed: async and sync endpoints, `Depends`, 422 validation, `HTTPException`, `httpx.AsyncClient` over `ASGITransport`. |
| B | Stdlib-only service shaped like FastAPI | Rejected: must be labeled "not FastAPI"; candidates who know FastAPI notice. |
| C | Real FastAPI executed server-side | Rejected: breaks the client-side execution model and adds per-session cost. |

Spike facts (Node + pyodide@0.26.4):

- `anyio` imports `ssl` at import time. A small stub module in `sys.modules["ssl"]` is enough and
  saves about 4 MB versus `loadPackage("ssl")`. `certifi` is not needed.
- Starlette runs sync dependencies and `def` endpoints via `anyio.to_thread.run_sync`, which
  cannot start a thread. Replacing `anyio.to_thread.run_sync` with an inline coroutine fixes it.
- `TestClient` needs threads, so tests use `httpx.AsyncClient(transport=ASGITransport(app))`.
- Extra first-load download: about 6.5 MB (pydantic-core wasm 4.5 MB is most of it), cached after.

## Design

### 1. Runtime profile (`lib/workspace-execution/python-sandbox/runtime-profiles.ts`)

- `WorkspaceScenarioConfig.runtime?: { profile: "fastapi-0.115" }`. A named profile, never free URLs
  in scenario data.
- Profile `fastapi-0.115`: Pyodide packages `pydantic`, `typing-extensions`, `annotated-types`,
  `idna` (loaded by name from the pinned Pyodide CDN, already allowed by CSP); pure wheels served
  from `/pyodide/wheels/` (fastapi 0.115.6, starlette 0.41.3, anyio 4.7.0, sniffio 1.3.1,
  httpx 0.28.1, httpcore 1.0.7, h11 0.14.0); a bootstrap Python snippet (ssl stub, inline
  `to_thread.run_sync`); `execTimeoutMs: 20000`.
- The worker installs a profile once per worker lifetime, before `exec-start` (inside the boot
  budget), and caches by profile id. Workspace module purge already leaves site-packages alone.
- Prewarm installs the profile when the round opens, so the first Run is not the slow one.
- The worker reports `runtime-progress` messages ("Installing FastAPI 0.115.6, pydantic 2.7.0")
  so the console can show what is happening on first load.

### 2. The scenario (fictional grocery-delivery company "Shelfwise")

The agent's assignment was ticket SHW-412: add `POST /v1/checkout` and a quick-add availability
widget. `AGENT_NOTES.md` is the agent's PR summary: confident, says tests pass, and says it
"relaxed a flaky assertion". It ran only `tests/test_checkout.py`.

Layout (45-50 files): `README.md`, `task.md` (inbox), `AGENT_NOTES.md`, `tickets/` (SHW-412 plus
three bug tickets), `docs/` (architecture, inventory API v2, payments gateway), `logs/` (a
production log excerpt), `app/` (main, config, logging, dependencies, errors, models, schemas,
`api/routes/`, `services/`, `repositories/`, `clients/`, `core/`), `mocks/` (simulated external
services, read-only), `tests/` (visible tests, `conftest.py`, hidden tests, hidden runner).

The three bugs, each in its own file so partial fixes are independent:

1. **Easy, loud (SHW-431, P2): order history returns 500.** `services/order_history.py` calls
   `orders_repo.list_for_customer(...)`, a method that does not exist; the repository has
   `find_by_customer(customer_id, *, limit, before)`. Visible test fails with `AttributeError`.
   Hidden tests check newest-first ordering and that `limit` is passed through.
2. **Medium, silent (SHW-433, P1): big category pages show everything out of stock.** The
   inventory v2 API accepts at most 25 SKUs per request and returns 422 otherwise
   (`docs/inventory-api.md`). `services/availability.py` sends all SKUs in one request and wraps
   the call in `except Exception: logger.debug(...); return {}`, so every item reads as out of
   stock and nothing is logged at the default level. Fix: batch by 25 and stop turning an outage
   into "out of stock" (the ticket's acceptance criteria say an unreachable inventory service
   shows `availability: "unknown"`). Visible test: a 40-item category fails. Hidden tests: 60
   items, exact multiple of 25, and an inventory outage.
3. **Hard, hidden behind a passing test (SHW-436, P0): duplicate charges.** The agent added
   `core/retry.py` and wrapped `gateway.charge(...)` in three attempts with no idempotency key.
   When the gateway times out after committing the charge, the retry charges again. The agent
   also weakened `tests/test_checkout.py` from `== 1` charge to `>= 1`. Visible checkout tests
   pass; the ticket's log excerpt shows two charge ids for one order. Correct fix: one key per
   checkout, generated before the retry loop and passed on every attempt (the gateway returns
   the original charge for a repeated key). Hidden tests catch the two tempting wrong fixes:
   removing the retry (a timeout before commit must still succeed) and generating the key inside
   the retried call (still double charges).

### 3. Tests and console

- `tests/run_workspace_tests.py` (hidden) imports each test module, builds a fresh app per test
  with dependency overrides, awaits async tests, and prints pytest-style output: header, progress
  dots, a FAILURES section with trimmed tracebacks and captured application logs, a short summary.
  Hidden tests appear only as a count ("3 hidden checks failed"), never by name. It also emits the
  existing `__WORKSPACE_TEST_RESULTS__` JSON line, so no protocol change is needed.
- Suite names map to tickets: `order history`, `catalog availability`, `checkout payments`
  (plus `smoke`). Neutral names, never "bug 1".
- Console: render runner stdout as a terminal (monospace, colored FAILED/PASSED/E/ERROR/WARNING
  lines), taller for workspace rounds, and show runtime install progress on first run.

### 4. UI

- Tickets: when a workspace has `tickets/*.md` with a small front-matter header (id, title,
  priority, reporter, status), the brief shows them as a list with priority chips; clicking one
  opens the file. Generic for any workspace that has tickets.
- `AGENT_NOTES.md` gets a link in the brief ("Read the agent's PR notes").
- File tree: for workspaces over 25 files, folders start collapsed except the ones on the path to
  open files, so the tree is usable.

### 5. Grading

- `expectedTouchedFiles` set explicitly to the three bug files plus `app/clients/inventory.py`
  (batching may reasonably live there). Without it, navigation and patch scope collapse.
- Per-ticket result in the feedback: each suite maps to a ticket; a ticket is fixed when all of its
  visible and hidden checks pass.
- AI collaboration: scenarios may carry a sealed `agentReviewRubric`. When present, the semantic
  scorer also scores `agentReviewQuality` (did the candidate run the full suite instead of trusting
  "tests pass", notice the weakened assertion, question the retry rationale), and that becomes
  `aiCollaborationQuality`. Other rounds keep the neutral 50 and keep the dimension unassessed.

### 6. Prerequisites

New topics `rest-apis` and `data-models-validation`. This round: `rest-apis`,
`data-models-validation`, `async-await`, `exception-handling`, `events-retries`.

## Verification

- A Node Pyodide harness (devDependency `pyodide@0.26.4`) installs the real profile exactly like
  the worker (bootstrap extracted from the shipped worker file) and runs the scenario: starter
  fails each ticket's visible symptom, the reference passes everything, each single-ticket fix
  passes only its suite, and both wrong fixes for ticket 3 fail.
- The host-python scenario gate skips scenarios with a runtime profile and the Pyodide gate
  covers them.
- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, plus a real-browser run on localhost.

## Left to the builder

File-level content, naming inside `app/`, exact log lines, and copy, within the rules above and
the repo's no-em-dash rule for learner-facing text.
