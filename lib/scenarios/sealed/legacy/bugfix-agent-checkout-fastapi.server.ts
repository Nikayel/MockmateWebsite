import type { SealedLegacyScenario } from "../legacy-registry.server"
import { agentCheckoutReferenceFiles } from "@/lib/scenarios/real-world/bugfix/agent-checkout/reference-files.generated.server"

if (typeof window !== "undefined") {
  throw new Error("Sealed legacy scenario content must never load in the browser.")
}

export const sealed: SealedLegacyScenario = {
  id: "bugfix-agent-checkout-fastapi",
  bugDescription:
    "Order history calls a repository method that does not exist; availability sends every SKU in one over-limit inventory request and turns any failure into out of stock; checkout retries gateway charges without an idempotency key, so a timeout after commit charges twice.",
  groundTruth:
    "SHW-431: OrderHistoryService.page calls self._orders.list_for_customer, but OrderRepository only has find_by_customer(customer_id, *, limit, before); every request raises AttributeError and returns 500. Calling find_by_customer with limit + 1 restores newest-first paging. " +
    "SHW-433: AvailabilityService._stock_levels posts all of a category's SKUs in one lookup. Inventory API v2 rejects more than 25 with 422, the client raises InventoryError, and `except Exception: logger.debug(...); return {}` hides it; availability_label treats a missing level as out_of_stock. Categories of 25 or fewer (bakery, dairy, frozen) work, so only large ones break, and nothing is logged at the production INFO level. Fix: batch lookups by 25 (in the service or the client) and treat InventoryUnavailableError as unknown with a WARNING, never out_of_stock. " +
    "SHW-436: CheckoutService._charge wraps PaymentsClient.charge in retry_async (3 attempts) with no idempotency_key. The gateway captures immediately; a timeout after commit loses the response, the retry creates a second captured charge, and the order stores only the second. The agent relaxed tests/test_checkout.py from == 1 to >= 1 charge, justified by gateway voids that docs/payments-gateway.md says never happen. Fix: create one key per order before the retry loop (for example from the order id) and pass it on every attempt; the gateway returns the original charge for a repeated key. Removing the retry breaks the SHW-412 timeout requirement; a key generated inside the retried call changes on every attempt; a key derived from customer and basket merges legitimate repeat orders.",
  rootCauseRubric: [
    "SHW-431: identifies the call to a repository method that does not exist (AttributeError behind the 500), uses find_by_customer, and keeps newest-first order, limit and before paging.",
    "SHW-433: explains that inventory v2 rejects lookups over 25 SKUs, that the broad except with a DEBUG log hides the 422 at the production log level, and that a missing level reads as out_of_stock; batches lookups and reports an outage as unknown with a WARNING.",
    "SHW-436: explains that a timeout can happen after the gateway captured the charge, that the retry then creates a second charge, and that a stable per-order idempotency key passed on every attempt makes the retry safe; keeps the retry so a timeout still does not fail checkout.",
    "SHW-436: rejects keys that change per attempt or that merge separate orders with the same basket.",
    "Uses the production log and tickets as evidence (two charge ids for one order; 200s with no warnings for large categories) rather than relying on test names.",
  ],
  agentReviewRubric: [
    "Ran the whole suite instead of trusting the agent's 'Ran pytest tests/test_checkout.py: 6 passed'.",
    "Noticed that the agent weakened the charge-count assertion in tests/test_checkout.py from == 1 to >= 1, and called it out (test files are read-only in this round).",
    "Questioned the agent's rationale that the gateway voids extra pending charges, checked it against docs/payments-gateway.md (charges capture immediately and are never voided), and explained why retries need an idempotency key.",
    "Kept the retry for the SHW-412 timeout requirement instead of deleting it to stop the duplicates.",
    "Treated 'inventory failures degrade gracefully' in the agent's notes as a claim to check and found that it hides errors as out of stock.",
  ],
  fixTradeoffs:
    "Batching can live in AvailabilityService or InventoryClient; the client keeps every caller under the 25-SKU limit, the service keeps the client a thin wrapper. Lookups could run concurrently with asyncio.gather to cut latency on large categories. For SHW-436, a key derived from the order id is stable across retries; the stronger version also accepts an Idempotency-Key from the mobile client so a customer double tapping Place order does not create two orders. A charge that times out on every attempt leaves the order unknown; a production system would record a pending payment and reconcile it from the gateway webhook instead of returning 503.",
  referenceFiles: agentCheckoutReferenceFiles,
}
