from typing import Annotated

from fastapi import APIRouter, Depends

from app.dependencies import get_availability_service, get_catalog
from app.repositories.catalog import CatalogRepository
from app.schemas import CategoryAvailabilityOut, CategoryOut
from app.services.availability import AvailabilityService

router = APIRouter(prefix="/v1/catalog", tags=["catalog"])


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(
    catalog: Annotated[CatalogRepository, Depends(get_catalog)],
) -> list[CategoryOut]:
    return [
        CategoryOut(slug=slug, product_count=count)
        for slug, count in catalog.category_counts().items()
    ]


@router.get("/categories/{slug}/availability", response_model=CategoryAvailabilityOut)
async def category_availability(
    slug: str,
    availability: Annotated[AvailabilityService, Depends(get_availability_service)],
) -> CategoryAvailabilityOut:
    products = await availability.for_category(slug)
    return CategoryAvailabilityOut(category=slug, products=products)
