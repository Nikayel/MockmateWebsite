"""Client for the transactional mail service."""

import httpx

from app.models import Order


class MailError(Exception):
    """A message could not be queued."""


class MailClient:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http

    async def send_order_confirmation(self, order: Order) -> str:
        """Queue the order confirmation email. Returns the mail service's message id."""
        payload = {
            "template": "order_confirmation",
            "customer_id": order.customer_id,
            "data": {
                "order_id": order.id,
                "total_cents": order.total_cents,
                "item_count": order.item_count,
            },
        }
        try:
            response = await self._http.post("/messages", json=payload)
        except httpx.TransportError as exc:
            raise MailError(f"mail service unreachable: {exc}") from exc
        if response.status_code != 202:
            raise MailError(f"mail service returned {response.status_code}")
        return response.json()["id"]
