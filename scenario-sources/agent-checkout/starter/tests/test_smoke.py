from tests.conftest import checkout_body, running_service


async def test_health_reports_ok() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/healthz")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


async def test_categories_list_every_category_with_counts() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/catalog/categories")
    assert response.status_code == 200
    counts = {row["slug"]: row["product_count"] for row in response.json()}
    assert counts["bakery"] == 12, counts
    assert counts["pantry"] == 60, counts


async def test_checkout_rejects_an_empty_basket() -> None:
    async with running_service() as svc:
        response = await svc.client.post("/v1/checkout", json=checkout_body(items=()))
        assert response.status_code == 422, response.text
        assert svc.gateway.charges == []


async def test_payment_webhook_is_acknowledged() -> None:
    event = {"type": "charge.captured", "data": {"id": "ch_test", "metadata": {"order_id": "ord_1"}}}
    async with running_service() as svc:
        response = await svc.client.post("/v1/webhooks/payments", json=event)
    assert response.status_code == 204
