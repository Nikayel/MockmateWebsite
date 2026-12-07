"""Product catalog. Seeded with a fixed assortment for local runs and tests."""

from collections.abc import Iterable, Iterator

from app.models import Product

_SEED: dict[str, tuple[str, int, tuple[str, ...]]] = {
    "bakery": ("BAK", 12, ("Sourdough loaf", "Seeded rye", "Bagels", "Croissants", "Pita", "Brioche buns")),
    "dairy": ("DAI", 18, ("Whole milk", "Oat milk", "Greek yogurt", "Cheddar", "Salted butter", "Feta")),
    "frozen": ("FRZ", 24, ("Garden peas", "Vanilla ice cream", "Cod fillets", "Dumplings", "Berry mix", "Pizza")),
    "produce": ("PRD", 40, ("Gala apples", "Bananas", "Baby spinach", "Roma tomatoes", "Avocados",
                            "Red onions", "Carrots", "Lemons", "Blueberries", "Broccoli")),
    "snacks": ("SNK", 50, ("Sea salt chips", "Pretzels", "Trail mix", "Dark chocolate", "Rice cakes",
                           "Popcorn", "Granola bars", "Almonds", "Cheese crackers", "Fruit leather")),
    "pantry": ("PAN", 60, ("Basmati rice", "Penne", "Black beans", "Olive oil", "Peanut butter", "Rolled oats",
                           "Chickpeas", "Passata", "Honey", "Ground coffee", "Jasmine rice", "Lentils")),
}
_VARIANTS = ("", "organic", "family size", "value pack", "large", "small")


def _seed_products() -> Iterator[Product]:
    for slug, (prefix, count, names) in _SEED.items():
        for index in range(count):
            variant = _VARIANTS[index // len(names)]
            base = names[index % len(names)]
            yield Product(
                sku=f"{prefix}-{index + 1:04d}",
                name=f"{base}, {variant}" if variant else base,
                category=slug,
                price_cents=149 + (index * 53) % 850,
            )


class CatalogRepository:
    def __init__(self, products: Iterable[Product]) -> None:
        self._by_sku: dict[str, Product] = {product.sku: product for product in products}

    @classmethod
    def with_seed_data(cls) -> "CatalogRepository":
        return cls(_seed_products())

    def get(self, sku: str) -> Product | None:
        return self._by_sku.get(sku)

    def list_category(self, slug: str) -> list[Product]:
        """Products in a category in shelf order (by SKU). Empty if the category does not exist."""
        products = [product for product in self._by_sku.values() if product.category == slug]
        return sorted(products, key=lambda product: product.sku)

    def category_counts(self) -> dict[str, int]:
        counts: dict[str, int] = {}
        for product in self._by_sku.values():
            counts[product.category] = counts.get(product.category, 0) + 1
        return dict(sorted(counts.items()))
