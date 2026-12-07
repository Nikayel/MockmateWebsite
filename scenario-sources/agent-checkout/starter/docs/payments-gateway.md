# Payments gateway

Third-party card processor. Base URL: `http://payments.internal/v1` (an egress
proxy adds credentials). Client: `app/clients/payments.py`.

## POST /charges
Creates a charge and captures it immediately. There is no separate
authorize step and no pending state: a charge that exists has been captured
and the customer's card has been debited.

Request:

```json
{
  "amount_cents": 8412,
  "currency": "USD",
  "customer_id": "c_3318",
  "payment_method_id": "pm_card_visa",
  "metadata": {"order_id": "ord_7f3a91c2"}
}
```

Optional header: `Idempotency-Key: <string up to 255 characters>`.

Response `200`:

```json
{"id": "ch_9a0c6e7741", "amount_cents": 8412, "currency": "USD",
 "customer_id": "c_3318", "status": "captured", "metadata": {"order_id": "ord_7f3a91c2"}}
```

Response `402`: the card was declined.

```json
{"error": {"code": "card_declined", "decline_code": "insufficient_funds"}}
```

Response `503`: the gateway did not process the request. Nothing was charged.

## Timeouts
Our client times out after `Settings.upstream_timeout_seconds` (2 s). A timeout
tells you nothing about the outcome. The gateway may never have received the
request, or it may have created and captured the charge and the response was
lost on the way back. The gateway reports p99 latency spikes of several seconds
a few times a month.

The gateway never voids or reverses a charge on its own. Refunds are a separate
API call, made by finance.

## Idempotency keys
When a request carries an `Idempotency-Key`, the gateway stores the result
against that key for 24 hours.

- A later request with the same key does not create a new charge. It returns
  the original charge with status 200, even if the original response was lost.
- A request with a new key, or with no key, is always a new charge.
- Keys are scoped to our merchant account. Two different keys never collide.

The gateway does not compare request bodies between requests that share a key.
