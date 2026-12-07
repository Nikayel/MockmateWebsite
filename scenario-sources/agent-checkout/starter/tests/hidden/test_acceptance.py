"""Acceptance checks for SHW-431, SHW-433 and SHW-436."""

import logging
from datetime import datetime, timedelta, timezone

from tests.conftest import CUSTOMER, assert_availability_matches, checkout_body, make_order, running_service

T0 = datetime(2026, 11, 1, 8, 0, tzinfo=timezone.utc)


class _Records(logging.Handler):
    def __init__(self) -> None:
        super().__init__(level=logging.DEBUG)
        self.records: list[logging.LogRecord] = []

    def emit(self, record: logging.LogRecord) -> None:
        self.records.append(record)


async def test_history_is_newest_first() -> None:
    async with running_service() as svc:
        for index, hours in enumerate([5, 1, 9, 3, 7]):
            svc.container.orders.add(make_order(f"ord_{index:04d}", "c_1042", T0 + timedelta(hours=hours)))
        response = await svc.client.get("/v1/customers/c_1042/orders")
    assert response.status_code == 200, response.text
    ids = [order["id"] for order in response.json()["orders"]]
    assert ids == ["ord_0002", "ord_0004", "ord_0000", "ord_0003", "ord_0001"], ids


async def test_history_limit_and_paging() -> None:
    async with running_service() as svc:
        for index in range(5):
            svc.container.orders.add(make_order(f"ord_{index:04d}", "c_1042", T0 + timedelta(days=index)))
        first = await svc.client.get("/v1/customers/c_1042/orders", params={"limit": 2})
        assert first.status_code == 200, first.text
        assert [order["id"] for order in first.json()["orders"]] == ["ord_0004", "ord_0003"]
        cursor = first.json()["next_before"]
        assert cursor is not None
        second = await svc.client.get("/v1/customers/c_1042/orders", params={"limit": 2, "before": cursor})
    assert second.status_code == 200, second.text
    assert [order["id"] for order in second.json()["orders"]] == ["ord_0002", "ord_0001"]


async def test_history_only_includes_the_customer() -> None:
    async with running_service() as svc:
        svc.container.orders.add(make_order("ord_0001", "c_1042", T0))
        svc.container.orders.add(make_order("ord_0002", "c_2210", T0 + timedelta(hours=1)))
        response = await svc.client.get("/v1/customers/c_2210/orders")
    assert response.status_code == 200, response.text
    assert [order["id"] for order in response.json()["orders"]] == ["ord_0002"]


async def test_sixty_item_category_matches_inventory() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/catalog/categories/pantry/availability")
        assert response.status_code == 200, response.text
        assert len(response.json()["products"]) == 60
        assert_availability_matches(response.json()["products"], svc.inventory)


async def test_fifty_item_category_matches_inventory() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/catalog/categories/snacks/availability")
        assert response.status_code == 200, response.text
        assert len(response.json()["products"]) == 50
        assert_availability_matches(response.json()["products"], svc.inventory)


async def test_inventory_outage_is_unknown_and_logged() -> None:
    capture = _Records()
    logging.getLogger().addHandler(capture)
    try:
        async with running_service() as svc:
            svc.inventory.go_down()
            response = await svc.client.get("/v1/catalog/categories/produce/availability")
    finally:
        logging.getLogger().removeHandler(capture)
    assert response.status_code == 200, response.text
    labels = {product["availability"] for product in response.json()["products"]}
    assert labels == {"unknown"}, labels
    assert any(record.levelno >= logging.WARNING for record in capture.records), "outage was not logged"


async def test_one_charge_when_gateway_times_out_after_commit() -> None:
    async with running_service() as svc:
        svc.gateway.fail_next("timeout_after_commit")
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 201, response.text
        charges = svc.gateway.charges_for(CUSTOMER)
        assert len(charges) == 1, f"{len(charges)} charges for one order"
        assert response.json()["payment_id"] == charges[0]["id"]


async def test_one_charge_after_repeated_timeouts() -> None:
    async with running_service() as svc:
        svc.gateway.fail_next("timeout_after_commit", times=2)
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 201, response.text
        charges = svc.gateway.charges_for(CUSTOMER)
        assert len(charges) == 1, f"{len(charges)} charges for one order"
        assert response.json()["payment_id"] == charges[0]["id"]


async def test_checkout_succeeds_when_gateway_times_out_before_commit() -> None:
    async with running_service() as svc:
        svc.gateway.fail_next("timeout_before_commit")
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 201, response.text
        assert len(svc.gateway.charges_for(CUSTOMER)) == 1


async def test_same_basket_twice_is_two_orders_and_two_charges() -> None:
    async with running_service() as svc:
        first = await svc.client.post("/v1/checkout", json=checkout_body())
        second = await svc.client.post("/v1/checkout", json=checkout_body())
        assert first.status_code == second.status_code == 201, second.text
        charges = svc.gateway.charges_for(CUSTOMER)
        assert len(charges) == 2, f"{len(charges)} charges for two orders"
        assert first.json()["payment_id"] != second.json()["payment_id"]


SUITES = {
    "order history": [
        test_history_is_newest_first,
        test_history_limit_and_paging,
        test_history_only_includes_the_customer,
    ],
    "catalog availability": [
        test_sixty_item_category_matches_inventory,
        test_fifty_item_category_matches_inventory,
        test_inventory_outage_is_unknown_and_logged,
    ],
    "checkout payments": [
        test_one_charge_when_gateway_times_out_after_commit,
        test_one_charge_after_repeated_timeouts,
        test_checkout_succeeds_when_gateway_times_out_before_commit,
        test_same_basket_twice_is_two_orders_and_two_charges,
    ],
}
