"""Stock badges for the quick-add widget (SHW-412)."""

import logging

from app.clients.inventory import InventoryClient, InventoryUnavailableError
from app.errors import NotFoundError
from app.repositories.catalog import CatalogRepository
from app.schemas import Availability, ProductAvailabilityOut

logger = logging.getLogger("shelfwise.availability")

LOW_STOCK_THRESHOLD = 5
INVENTORY_LOOKUP_LIMIT = 25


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
                availability=availability_label(levels, product.sku),
                quantity_available=levels.get(product.sku) if levels is not None else None,
            )
            for product in products
        ]

    async def _stock_levels(self, skus: list[str]) -> dict[str, int] | None:
        """Stock per SKU, or None when the inventory service cannot be reached.

        Inventory API v2 accepts at most 25 SKUs per lookup, so larger categories
        are split into batches.
        """
        levels: dict[str, int] = {}
        try:
            for start in range(0, len(skus), INVENTORY_LOOKUP_LIMIT):
                batch = skus[start : start + INVENTORY_LOOKUP_LIMIT]
                levels.update(await self._inventory.stock_levels(batch))
        except InventoryUnavailableError as exc:
            logger.warning("inventory unavailable, reporting %d products as unknown: %s", len(skus), exc)
            return None
        return levels


def availability_label(levels: dict[str, int] | None, sku: str) -> Availability:
    if levels is None:
        return "unknown"
    quantity = levels.get(sku, 0)
    if quantity <= 0:
        return "out_of_stock"
    if quantity <= LOW_STOCK_THRESHOLD:
        return "low_stock"
    return "in_stock"
