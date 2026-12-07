from typing import Annotated

from fastapi import APIRouter, Depends, status

from app.dependencies import get_checkout_service
from app.schemas import CheckoutRequest, OrderOut
from app.services.checkout_service import CheckoutService

router = APIRouter(prefix="/v1", tags=["checkout"])


@router.post("/checkout", response_model=OrderOut, status_code=status.HTTP_201_CREATED)
async def checkout(
    request: CheckoutRequest,
    service: Annotated[CheckoutService, Depends(get_checkout_service)],
) -> OrderOut:
    order = await service.place_order(request)
    return OrderOut.model_validate(order)
