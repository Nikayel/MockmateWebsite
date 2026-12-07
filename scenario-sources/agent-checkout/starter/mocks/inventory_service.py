"""Simulated inventory service, API v2 (docs/inventory-api.md)."""

import json
import re

import httpx

MAX_SKUS_PER_LOOKUP = 25
_SKU = re.compile(r"^[A-Z]{3}-\d{4}$")


def default_stock(sku: str) -> int:
    """Deterministic stock level so every run sees the same shelves."""
    prefix, number = sku.split("-")
    return (int(number) * 7 + sum(map(ord, prefix))) % 19


class InventoryService:
    def __init__(self) -> None:
        self.lookups: list[list[str]] = []
        self._overrides: dict[str, int] = {}
        self._down = False

    def set_stock(self, sku: str, available: int) -> None:
        self._overrides[sku] = available

    def available(self, sku: str) -> int:
        return self._overrides.get(sku, default_stock(sku))

    def go_down(self) -> None:
        """Refuse connections until come_back() is called."""
        self._down = True

    def come_back(self) -> None:
        self._down = False

    def handle(self, request: httpx.Request) -> httpx.Response:
        if self._down:
            raise httpx.ConnectError("connection refused", request=request)
        if request.method == "POST" and request.url.path == "/v2/stock/lookup":
            return self._lookup(json.loads(request.content or b"{}"))
        return _error(404, "not_found", f"no route for {request.method} {request.url.path}")

    def _lookup(self, body: dict) -> httpx.Response:
        skus = body.get("skus")
        if not isinstance(skus, list) or not 1 <= len(skus) <= MAX_SKUS_PER_LOOKUP:
            return _error(
                422,
                "invalid_sku_count",
                f"skus must contain between 1 and {MAX_SKUS_PER_LOOKUP} entries",
            )
        self.lookups.append(list(skus))
        known = [sku for sku in skus if isinstance(sku, str) and _SKU.match(sku)]
        return httpx.Response(
            200,
            json={
                "items": [{"sku": sku, "available": self.available(sku)} for sku in known],
                "unknown_skus": [sku for sku in skus if sku not in known],
            },
        )


def _error(status_code: int, code: str, message: str) -> httpx.Response:
    return httpx.Response(status_code, json={"error": {"code": code, "message": message}})
