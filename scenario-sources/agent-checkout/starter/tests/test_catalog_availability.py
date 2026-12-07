from tests.conftest import assert_availability_matches, running_service


async def test_bakery_availability_matches_inventory() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/catalog/categories/bakery/availability")
        assert response.status_code == 200, response.text
        assert len(response.json()["products"]) == 12
        assert_availability_matches(response.json()["products"], svc.inventory)


async def test_produce_availability_matches_inventory() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/catalog/categories/produce/availability")
        assert response.status_code == 200, response.text
        assert len(response.json()["products"]) == 40
        assert_availability_matches(response.json()["products"], svc.inventory)


async def test_unknown_category_returns_404() -> None:
    async with running_service() as svc:
        response = await svc.client.get("/v1/catalog/categories/hardware/availability")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
