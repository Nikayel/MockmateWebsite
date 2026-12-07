"""Gateway webhooks. Signatures are verified at the edge proxy before requests reach the API."""

import logging

from fastapi import APIRouter, status

from app.schemas import PaymentWebhookEvent

logger = logging.getLogger("shelfwise.webhooks")

router = APIRouter(prefix="/v1/webhooks", tags=["webhooks"])


@router.post("/payments", status_code=status.HTTP_204_NO_CONTENT)
async def payments_webhook(event: PaymentWebhookEvent) -> None:
    charge = event.data
    logger.info(
        "gateway event %s charge=%s order=%s amount=%s",
        event.type,
        charge.get("id"),
        (charge.get("metadata") or {}).get("order_id"),
        charge.get("amount_cents"),
    )
