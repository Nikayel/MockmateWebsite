"""Order storage. Production uses Postgres behind this same interface."""

from datetime import datetime

from app.models import Order


class OrderRepository:
    def __init__(self) -> None:
        self._orders: dict[str, Order] = {}

    def add(self, order: Order) -> None:
        if order.id in self._orders:
            raise ValueError(f"order {order.id} already exists")
        self._orders[order.id] = order

    def get(self, order_id: str) -> Order | None:
        return self._orders.get(order_id)

    def find_by_customer(
        self, customer_id: str, *, limit: int, before: datetime | None = None
    ) -> list[Order]:
        """A customer's orders, newest first, optionally only those placed before `before`."""
        rows = [
            order
            for order in self._orders.values()
            if order.customer_id == customer_id and (before is None or order.placed_at < before)
        ]
        rows.sort(key=lambda order: order.placed_at, reverse=True)
        return rows[:limit]

    def count(self) -> int:
        return len(self._orders)
