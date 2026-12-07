from datetime import datetime, timezone

from tests.conftest import make_order, running_service


async def test_order_history_lists_the_customers_orders() -> None:
    async with running_service() as svc:
        svc.container.orders.add(make_order("ord_0001", "c_1042", datetime(2026, 11, 2, 9, 0, tzinfo=timezone.utc)))
        svc.container.orders.add(make_order("ord_0002", "c_1042", datetime(2026, 11, 20, 18, 30, tzinfo=timezone.utc)))
        response = await svc.client.get("/v1/customers/c_1042/orders")
    assert response.status_code == 200, response.text
    assert {order["id"] for order in response.json()["orders"]} == {"ord_0001", "ord_0002"}


async def test_order_history_is_empty_for_a_new_customer() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/customers/c_9999/orders")
    assert response.status_code == 200, response.text
    assert response.json() == {"orders": [], "next_before": None}


async def test_order_history_rejects_a_zero_limit() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/customers/c_1042/orders", params={"limit": 0})
    assert response.status_code == 422
