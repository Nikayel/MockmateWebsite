"""Client for the payments gateway (see docs/payments-gateway.md)."""

from dataclasses import dataclass

import httpx


class PaymentError(Exception):
    """The gateway failed or returned an unexpected response."""


class PaymentTimeoutError(PaymentError):
    """No response arrived in time. The charge may or may not have been created."""


class PaymentDeclinedError(PaymentError):
    def __init__(self, decline_code: str) -> None:
        super().__init__(f"card declined: {decline_code}")
        self.decline_code = decline_code


@dataclass(frozen=True)
class Charge:
    id: str
    amount_cents: int
    currency: str
    status: str


class PaymentsClient:
    def __init__(self, http: httpx.AsyncClient) -> None:
        self._http = http

    async def charge(
        self,
        *,
        amount_cents: int,
        currency: str,
        customer_id: str,
        payment_method_id: str,
        metadata: dict[str, str] | None = None,
        idempotency_key: str | None = None,
    ) -> Charge:
        """Create and capture a charge. See docs/payments-gateway.md for idempotency_key."""
        headers = {"Idempotency-Key": idempotency_key} if idempotency_key else {}
        payload = {
            "amount_cents": amount_cents,
            "currency": currency,
            "customer_id": customer_id,
            "payment_method_id": payment_method_id,
            "metadata": metadata or {},
        }
        try:
            response = await self._http.post("/charges", json=payload, headers=headers)
        except httpx.TimeoutException as exc:
            raise PaymentTimeoutError("payments gateway timed out") from exc
        except httpx.TransportError as exc:
            raise PaymentError(f"payments gateway unreachable: {exc}") from exc

        body = response.json()
        if response.status_code == 402:
            raise PaymentDeclinedError(body["error"].get("decline_code", "unknown"))
        if response.status_code != 200:
            raise PaymentError(f"gateway returned {response.status_code}: {body.get('error')}")
        return Charge(
            id=body["id"],
            amount_cents=body["amount_cents"],
            currency=body["currency"],
            status=body["status"],
        )
