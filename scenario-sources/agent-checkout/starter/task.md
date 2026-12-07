# On call: Thursday, December 4

You are on call for the Shelfwise API the morning after a coding agent's checkout PR (SHW-412) deployed. Triage tickets SHW-431, SHW-433 and SHW-436, reproduce each one, fix it in app/, and explain how you know each fix works.

On Tuesday a coding agent was assigned SHW-412 (checkout and the quick-add
availability widget). Its PR merged and deployed Wednesday at 07:58 UTC. The
agent's PR summary is in `AGENT_NOTES.md`. Three tickets came in overnight:

| Ticket | Priority | Summary |
| --- | --- | --- |
| [SHW-436](tickets/SHW-436.md) | P0 | Customers charged twice for a single order |
| [SHW-433](tickets/SHW-433.md) | P1 | Quick-add shows whole categories as out of stock |
| [SHW-431](tickets/SHW-431.md) | P2 | Order history page shows an error for every customer |

## What to do
1. Triage: read the tickets and decide the order you will work in.
2. For each ticket, reproduce it, find the cause in the code, and fix it in `app/`.
3. Explain what went wrong and how you know your fix works.

Each ticket can be fixed on its own, and partial progress counts. Each ticket's
acceptance criteria are checked by hidden tests when you click **Run Tests**.
Test files are read-only in this round. If you think a test is wrong or missing, say so and
explain what it should check.
Do not change `mocks/`; other teams' suites depend on it.

## Done means
- SHW-431: order history returns the customer's orders newest first, honors limit, and pages with before.
- SHW-433: availability matches inventory for categories of any size; an inventory outage reads unknown and is logged at WARNING or above.
- SHW-436: one order produces exactly one captured charge even when the gateway times out, a timeout still does not fail checkout, and a repeated basket is a new order with its own charge.
- Each fix is explained with evidence and verified with the full suite.

## Where to look
- `tickets/SHW-412.md`: the original feature ticket and its requirements
- `docs/`: architecture, inventory API v2, payments gateway
- `logs/api-2026-12-03.log`: production log excerpt from Wednesday
- `README.md`: layout and how tests run
