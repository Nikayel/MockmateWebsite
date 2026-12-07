"""Stock badges for the quick-add widget (SHW-412)."""

import logging

from app.clients.inventory import InventoryClient, InventoryUnavailableError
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
                availability="unknown" if levels is None else availability_label(levels.get(product.sku)),
                quantity_available=None if levels is None else levels.get(product.sku),
            )
            for product in products
        ]

    async def _stock_levels(self, skus: list[str]) -> dict[str, int] | None:
        try:
            return await self._inventory.stock_levels(skus)
        except InventoryUnavailableError:
            logger.exception("stock lookup failed for %d skus", len(skus))
            return None


def availability_label(quantity: int | None) -> Availability:
    if not quantity:
        return "out_of_stock"
    if quantity <= LOW_STOCK_THRESHOLD:
        return "low_stock"
    return "in_stock"
