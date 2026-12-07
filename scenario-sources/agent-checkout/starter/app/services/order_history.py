"""Order history for the account page."""

from dataclasses import dataclass
from datetime import datetime

from app.models import Order
from app.repositories.orders import OrderRepository


@dataclass(frozen=True)
class OrderHistoryPage:
    orders: list[Order]
    next_before: datetime | None


class OrderHistoryService:
    def __init__(self, orders: OrderRepository) -> None:
        self._orders = orders

    def page(
        self, customer_id: str, *, limit: int, before: datetime | None = None
    ) -> OrderHistoryPage:
        """One page of a customer's orders, newest first.

        Reads one extra row to learn whether an older page exists. `next_before` is
        the placed_at of the last order on this page; clients send it back as
        `before` to fetch the next page.
        """
        rows = self._orders.list_for_customer(customer_id, limit=limit + 1, before=before)
        page = rows[:limit]
        next_before = page[-1].placed_at if len(rows) > limit else None
        return OrderHistoryPage(orders=page, next_before=next_before)
