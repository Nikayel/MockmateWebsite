from tests.conftest import CUSTOMER, checkout_body, running_service


async def test_checkout_creates_order_and_charges_card() -> None:
    async with running_service() as svc:
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 201, response.text
        order = response.json()
        charges = svc.gateway.charges_for(CUSTOMER)
        assert len(charges) == 1
        assert order["payment_id"] == charges[0]["id"]
        assert charges[0]["amount_cents"] == order["total_cents"]
        assert svc.container.orders.get(order["id"]) is not None


async def test_checkout_rejects_unknown_sku() -> None:
    async with running_service() as svc:
        response = await svc.client.post("/v1/checkout", json=checkout_body(items=(("BAK-0999", 1),)))
        assert response.status_code == 404, response.text
        assert svc.gateway.charges == []


async def test_checkout_rejects_out_of_stock_item() -> None:
    async with running_service() as svc:
        svc.inventory.set_stock("BAK-0001", 0)
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 409, response.text
        assert response.json()["error"]["code"] == "out_of_stock"
        assert svc.gateway.charges == []


async def test_checkout_declined_card_returns_402() -> None:
    async with running_service() as svc:
        response = await svc.client.post(
            "/v1/checkout", json=checkout_body(payment_method_id="pm_card_declined")
        )
        assert response.status_code == 402, response.text
        assert svc.container.orders.count() == 0


async def test_checkout_sends_confirmation_email() -> None:
    async with running_service() as svc:
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 201, response.text
        assert [message["data"]["order_id"] for message in svc.mail.outbox] == [response.json()["id"]]


async def test_checkout_recovers_from_gateway_timeout() -> None:
    async with running_service() as svc:
        svc.gateway.fail_next("timeout_after_commit")
        response = await svc.client.post("/v1/checkout", json=checkout_body())
        assert response.status_code == 201, response.text
        assert len(svc.gateway.charges_for(CUSTOMER)) >= 1
