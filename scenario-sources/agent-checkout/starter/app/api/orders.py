from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.dependencies import get_order_history_service
from app.schemas import OrderHistoryOut, OrderSummaryOut
from app.services.order_history import OrderHistoryService

router = APIRouter(prefix="/v1/customers", tags=["orders"])


@router.get("/{customer_id}/orders", response_model=OrderHistoryOut)
def list_customer_orders(
    customer_id: str,
    history: Annotated[OrderHistoryService, Depends(get_order_history_service)],
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    before: datetime | None = None,
) -> OrderHistoryOut:
    page = history.page(customer_id, limit=limit, before=before)
    return OrderHistoryOut(
        orders=[OrderSummaryOut.from_order(order) for order in page.orders],
        next_before=page.next_before,
    )
