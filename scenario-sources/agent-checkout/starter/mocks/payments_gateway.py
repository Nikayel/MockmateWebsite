"""Simulated payments gateway (docs/payments-gateway.md).

Faults are queued with fail_next() and consumed one per charge request:

- "timeout_before_commit": the request times out and no charge is created.
- "timeout_after_commit": the charge is created and captured, then the response is lost.
- "unavailable": the gateway answers 503 and creates nothing.
"""

import hashlib
import json
from typing import Any

import httpx

DECLINED_PAYMENT_METHOD = "pm_card_declined"
FAULTS = ("timeout_before_commit", "timeout_after_commit", "unavailable")


class PaymentsGateway:
    def __init__(self) -> None:
        self.charges: list[dict[str, Any]] = []
        self.requests: list[dict[str, Any]] = []
        self._faults: list[str] = []
        self._by_idempotency_key: dict[str, dict[str, Any]] = {}

    def fail_next(self, fault: str, times: int = 1) -> None:
        if fault not in FAULTS:
            raise ValueError(f"unknown fault {fault!r}, expected one of {FAULTS}")
        self._faults.extend([fault] * times)

    def charges_for(self, customer_id: str) -> list[dict[str, Any]]:
        return [charge for charge in self.charges if charge["customer_id"] == customer_id]

    def handle(self, request: httpx.Request) -> httpx.Response:
        if request.method == "POST" and request.url.path == "/v1/charges":
            return self._create_charge(request)
        return _error(404, "not_found", f"no route for {request.method} {request.url.path}")

    def _create_charge(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(request.content)
        key = request.headers.get("Idempotency-Key")
        self.requests.append({"body": body, "idempotency_key": key})

        if key is not None and key in self._by_idempotency_key:
            return httpx.Response(200, json=self._by_idempotency_key[key])

        fault = self._faults.pop(0) if self._faults else None
        if fault == "timeout_before_commit":
            raise httpx.ReadTimeout("gateway did not respond", request=request)
        if fault == "unavailable":
            return _error(503, "unavailable", "gateway temporarily unavailable")
        if body["payment_method_id"] == DECLINED_PAYMENT_METHOD:
            return httpx.Response(
                402,
                json={"error": {"code": "card_declined", "decline_code": "insufficient_funds"}},
            )

        charge = {
            "id": self._next_charge_id(),
            "amount_cents": body["amount_cents"],
            "currency": body["currency"],
            "customer_id": body["customer_id"],
            "status": "captured",
            "metadata": body.get("metadata", {}),
        }
        self.charges.append(charge)
        if key is not None:
            self._by_idempotency_key[key] = charge

        if fault == "timeout_after_commit":
            raise httpx.ReadTimeout("gateway did not respond", request=request)
        return httpx.Response(200, json=charge)

    def _next_charge_id(self) -> str:
        digest = hashlib.sha1(f"charge-{len(self.charges) + 1}".encode()).hexdigest()
        return f"ch_{digest[:10]}"


def _error(status_code: int, code: str, message: str) -> httpx.Response:
    return httpx.Response(status_code, json={"error": {"code": code, "message": message}})
