"""Checkout: price the basket, confirm stock, charge the card, store the order (SHW-412)."""

import logging

from app.clients.inventory import InventoryClient, InventoryError
from app.clients.mail import MailClient, MailError
from app.clients.payments import (
    Charge,
    PaymentDeclinedError,
    PaymentError,
    PaymentsClient,
    PaymentTimeoutError,
)
from app.config import Settings
from app.core.retry import retry_async
from app.errors import (
    NotFoundError,
    OutOfStockError,
    PaymentFailedError,
    UpstreamUnavailableError,
)
from app.models import Order, OrderLine, new_order_id
from app.repositories.catalog import CatalogRepository
from app.repositories.orders import OrderRepository
from app.schemas import CheckoutRequest

logger = logging.getLogger("shelfwise.checkout")


class CheckoutService:
    def __init__(
        self,
        *,
        settings: Settings,
        catalog: CatalogRepository,
        orders: OrderRepository,
        inventory: InventoryClient,
        payments: PaymentsClient,
        mail: MailClient,
    ) -> None:
        self._settings = settings
        self._catalog = catalog
        self._orders = orders
        self._inventory = inventory
        self._payments = payments
        self._mail = mail

    async def place_order(self, request: CheckoutRequest) -> Order:
        lines = self._price_lines(request)
        await self._ensure_in_stock(lines)

        subtotal = sum(line.total_cents for line in lines)
        delivery_fee = (
            0
            if subtotal >= self._settings.free_delivery_threshold_cents
            else self._settings.delivery_fee_cents
        )
        order_id = new_order_id()
        charge = await self._charge(order_id, request, subtotal + delivery_fee)

        order = Order(
            id=order_id,
            customer_id=request.customer_id,
            lines=lines,
            subtotal_cents=subtotal,
            delivery_fee_cents=delivery_fee,
            total_cents=subtotal + delivery_fee,
            payment_id=charge.id,
        )
        self._orders.add(order)
        logger.info(
            "order %s placed for %s: total=%d charge=%s",
            order.id, order.customer_id, order.total_cents, charge.id,
        )
        await self._send_confirmation(order)
        return order

    def _price_lines(self, request: CheckoutRequest) -> list[OrderLine]:
        lines = []
        for item in request.items:
            product = self._catalog.get(item.sku)
            if product is None:
                raise NotFoundError(f"unknown SKU {item.sku}")
            lines.append(OrderLine(product.sku, product.name, item.quantity, product.price_cents))
        return lines

    async def _ensure_in_stock(self, lines: list[OrderLine]) -> None:
        try:
            levels = await self._inventory.stock_levels([line.sku for line in lines])
        except InventoryError as exc:
            raise UpstreamUnavailableError("stock check failed, try again") from exc
        for line in lines:
            if levels.get(line.sku, 0) < line.quantity:
                raise OutOfStockError(f"{line.sku} has fewer than {line.quantity} units available")

    async def _charge(self, order_id: str, request: CheckoutRequest, amount_cents: int) -> Charge:
        # One key per order, reused on every attempt: a retry after a timeout that
        # happened after the gateway committed returns the original charge.
        idempotency_key = f"checkout-{order_id}"
        try:
            return await retry_async(
                lambda: self._payments.charge(
                    amount_cents=amount_cents,
                    currency=self._settings.currency,
                    customer_id=request.customer_id,
                    payment_method_id=request.payment_method_id,
                    metadata={"order_id": order_id},
                    idempotency_key=idempotency_key,
                ),
                attempts=self._settings.payment_attempts,
                backoff_seconds=self._settings.payment_retry_backoff_seconds,
                retry_on=(PaymentTimeoutError,),
                label=f"charge for order {order_id}",
            )
        except PaymentDeclinedError as exc:
            raise PaymentFailedError(f"payment declined ({exc.decline_code})") from exc
        except PaymentError as exc:
            raise UpstreamUnavailableError("payment could not be confirmed, try again") from exc

    async def _send_confirmation(self, order: Order) -> None:
        try:
            await self._mail.send_order_confirmation(order)
        except MailError as exc:
            logger.warning("confirmation email for order %s not sent: %s", order.id, exc)
