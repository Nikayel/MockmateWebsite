"""Request and response models for the public API."""

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models import Order

Availability = Literal["in_stock", "low_stock", "out_of_stock", "unknown"]


class CheckoutItem(BaseModel):
    model_config = ConfigDict(extra="forbid")

    sku: str = Field(pattern=r"^[A-Z]{3}-\d{4}$")
    quantity: int = Field(ge=1, le=24)


class CheckoutRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    customer_id: str = Field(min_length=1, max_length=64)
    payment_method_id: str = Field(min_length=1, max_length=64)
    items: list[CheckoutItem] = Field(min_length=1, max_length=25)

    @field_validator("items")
    @classmethod
    def skus_are_unique(cls, items: list[CheckoutItem]) -> list[CheckoutItem]:
        skus = [item.sku for item in items]
        if len(skus) != len(set(skus)):
            raise ValueError("each SKU may appear once; adjust the quantity instead")
        return items


class OrderLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    sku: str
    name: str
    quantity: int
    unit_price_cents: int
    total_cents: int


class OrderOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    customer_id: str
    status: str
    lines: list[OrderLineOut]
    subtotal_cents: int
    delivery_fee_cents: int
    total_cents: int
    payment_id: str | None
    placed_at: datetime


class OrderSummaryOut(BaseModel):
    id: str
    status: str
    item_count: int
    total_cents: int
    payment_id: str | None
    placed_at: datetime

    @classmethod
    def from_order(cls, order: Order) -> "OrderSummaryOut":
        return cls(
            id=order.id,
            status=order.status,
            item_count=order.item_count,
            total_cents=order.total_cents,
            payment_id=order.payment_id,
            placed_at=order.placed_at,
        )


class OrderHistoryOut(BaseModel):
    orders: list[OrderSummaryOut]
    next_before: datetime | None = None


class CategoryOut(BaseModel):
    slug: str
    product_count: int


class ProductAvailabilityOut(BaseModel):
    sku: str
    name: str
    price_cents: int
    availability: Availability
    quantity_available: int | None = None


class CategoryAvailabilityOut(BaseModel):
    category: str
    products: list[ProductAvailabilityOut]


class PaymentWebhookEvent(BaseModel):
    type: str
    data: dict[str, Any]
