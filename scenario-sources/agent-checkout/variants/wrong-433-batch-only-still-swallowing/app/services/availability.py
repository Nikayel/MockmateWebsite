"""Stock badges for the quick-add widget (SHW-412)."""

import logging

from app.clients.inventory import InventoryClient
from app.errors import NotFoundError
from app.repositories.catalog import CatalogRepository
from app.schemas import Availability, ProductAvailabilityOut

logger = logging.getLogger("shelfwise.availability")

LOW_STOCK_THRESHOLD = 5


class AvailabilityService:
    def __init__(self, catalog: CatalogRepository, inventory: InventoryClient) -> None:
        self._catalog = catalog
        self._inventory = inventory

    async def for_category(self, slug: str) -> list[ProductAvailabilityOut]:
        products = self._catalog.list_category(slug)
        if not products:
            raise NotFoundError(f"category {slug!r} does not exist")

        levels = await self._stock_levels([product.sku for product in products])
        return [
            ProductAvailabilityOut(
                sku=product.sku,
                name=product.name,
                price_cents=product.price_cents,
                availability=availability_label(levels.get(product.sku)),
                quantity_available=levels.get(product.sku),
            )
            for product in products
        ]

    async def _stock_levels(self, skus: list[str]) -> dict[str, int]:
        try:
            levels: dict[str, int] = {}
            for start in range(0, len(skus), 25):
                levels.update(await self._inventory.stock_levels(skus[start : start + 25]))
            return levels
        except Exception:
            logger.debug("stock lookup failed for %d skus", len(skus))
            return {}


def availability_label(quantity: int | None) -> Availability:
    if not quantity:
        return "out_of_stock"
    if quantity <= LOW_STOCK_THRESHOLD:
        return "low_stock"
    return "in_stock"
