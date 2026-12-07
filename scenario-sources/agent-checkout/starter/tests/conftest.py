"""Shared test helpers. Every test builds its own app, repositories and simulated upstreams."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from datetime import datetime
from typing import Any

import httpx

from app.config import Settings
from app.dependencies import Container
from app.main import create_app
from app.models import Order, OrderLine
from mocks import Sandbox
from mocks.inventory_service import InventoryService
from mocks.mail_service import MailService
from mocks.payments_gateway import PaymentsGateway

CUSTOMER = "c_1001"


@dataclass
class ServiceHarness:
    client: httpx.AsyncClient
    sandbox: Sandbox
    container: Container

    @property
    def gateway(self) -> PaymentsGateway:
        return self.sandbox.payments

    @property
    def inventory(self) -> InventoryService:
        return self.sandbox.inventory

    @property
    def mail(self) -> MailService:
        return self.sandbox.mail


@asynccontextmanager
async def running_service(**settings: Any) -> AsyncIterator[ServiceHarness]:
    """A fresh app wired to fresh simulated upstreams. Retry backoff is off by default."""
    sandbox = Sandbox()
    app = create_app(
        Settings(**{"payment_retry_backoff_seconds": 0.0, **settings}),
        transports=sandbox.transports(),
    )
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
        yield ServiceHarness(client=client, sandbox=sandbox, container=app.state.container)


def checkout_body(
    customer_id: str = CUSTOMER,
    items: tuple[tuple[str, int], ...] = (("BAK-0001", 2), ("DAI-0003", 1)),
    payment_method_id: str = "pm_card_visa",
) -> dict[str, Any]:
    return {
        "customer_id": customer_id,
        "payment_method_id": payment_method_id,
        "items": [{"sku": sku, "quantity": quantity} for sku, quantity in items],
    }


def make_order(order_id: str, customer_id: str, placed_at: datetime, total_cents: int = 2599) -> Order:
    line = OrderLine("PAN-0001", "Basmati rice", 1, total_cents)
    return Order(
        id=order_id,
        customer_id=customer_id,
        lines=[line],
        subtotal_cents=total_cents,
        delivery_fee_cents=0,
        total_cents=total_cents,
        payment_id=f"ch_seed{order_id[-4:]}",
        placed_at=placed_at,
    )


def expected_availability(available: int) -> str:
    """SHW-412: 0 is out of stock, 1 to 5 is low stock, more is in stock."""
    if available <= 0:
        return "out_of_stock"
    return "low_stock" if available <= 5 else "in_stock"


def assert_availability_matches(products: list[dict[str, Any]], inventory: InventoryService) -> None:
    mismatches = [
        (product["sku"], expected_availability(inventory.available(product["sku"])), product["availability"])
        for product in products
        if product["availability"] != expected_availability(inventory.available(product["sku"]))
    ]
    if mismatches:
        sku, expected, actual = mismatches[0]
        raise AssertionError(
            f"{len(mismatches)} of {len(products)} products disagree with inventory; "
            f"first: {sku} expected {expected!r}, got {actual!r}"
        )
