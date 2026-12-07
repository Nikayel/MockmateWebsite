"""Client for the inventory service (API v2, see docs/inventory-api.md)."""

from collections.abc import Sequence

import httpx


class InventoryError(Exception):
    """The inventory service rejected a request."""


class InventoryUnavailableError(InventoryError):
    """The inventory service could not be reached or returned a 5xx."""


class InventoryClient:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http

    async def stock_levels(self, skus: Sequence[str]) -> dict[str, int]:
        """Units available per SKU from POST /stock/lookup."""
        try:
            response = await self._http.post("/stock/lookup", json={"skus": list(skus)})
        except httpx.TransportError as exc:
            raise InventoryUnavailableError(f"inventory unreachable: {exc}") from exc
        if response.status_code >= 500:
            raise InventoryUnavailableError(f"inventory returned {response.status_code}")
        if response.status_code != 200:
            raise InventoryError(
                f"inventory rejected stock lookup ({response.status_code}): {_error_message(response)}"
            )
        return {item["sku"]: item["available"] for item in response.json()["items"]}


def _error_message(response: httpx.Response) -> str:
    try:
        return response.json()["error"]["message"]
    except (ValueError, KeyError, TypeError):
        return response.text[:200]
