"""Domain records stored by the repositories."""

from dataclasses import dataclass, field
from datetime import datetime, timezone
from uuid import uuid4


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_order_id() -> str:
    return f"ord_{uuid4().hex[:8]}"


@dataclass(frozen=True)
class Product:
    sku: str
    name: str
    category: str
    price_cents: int


@dataclass(frozen=True)
class OrderLine:
    sku: str
    name: str
    quantity: int
    unit_price_cents: int

    @property
    def total_cents(self) -> int:
        return self.quantity * self.unit_price_cents


@dataclass
class Order:
    id: str
    customer_id: str
    lines: list[OrderLine]
    subtotal_cents: int
    delivery_fee_cents: int
    total_cents: int
    payment_id: str | None
    placed_at: datetime = field(default_factory=utcnow)
    status: str = "confirmed"

    @property
    def item_count(self) -> int:
        return sum(line.quantity for line in self.lines)
