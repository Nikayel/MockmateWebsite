# Inventory service API (v2)

Owned by the Fulfillment team. Base URL: `http://inventory.internal/v2`
(`Settings.inventory_base_url`). Internal network only, no auth.

## POST /stock/lookup
Current units available for a set of SKUs.

Request:

```json
{"skus": ["PRD-0001", "PRD-0002"]}
```

- `skus` must contain between 1 and 25 entries. This limit is enforced: larger
  requests are rejected, not truncated.
- SKUs that inventory does not recognise are returned in `unknown_skus`.

Response `200`:

```json
{
  "items": [
    {"sku": "PRD-0001", "available": 9},
    {"sku": "PRD-0002", "available": 0}
  ],
  "unknown_skus": []
}
```

`available` is units on hand minus units reserved for open orders. It is never
negative.

Response `422` (too many or too few SKUs):

```json
{"error": {"code": "invalid_sku_count", "message": "skus must contain between 1 and 25 entries"}}
```

Response `503`: the service is in maintenance or degraded. Retry later.

## Changes from v1
- v1 accepted up to 500 SKUs per request. v2 lowered the limit to 25 to keep
  p99 latency under 50 ms. Callers with more SKUs send several requests.
- `quantity` was renamed to `available`.
- Error bodies use the `{"error": {...}}` envelope.

## Availability
Inventory runs a weekly maintenance window (Tuesday 03:00 to 03:20 UTC). During
that window and during incidents, connections may be refused. Callers should
treat that as "stock level unknown", not as zero stock.
