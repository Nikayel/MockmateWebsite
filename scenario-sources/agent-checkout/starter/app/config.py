"""Runtime settings for the Shelfwise API."""

import os
from functools import lru_cache

from pydantic import BaseModel, ConfigDict, Field


class Settings(BaseModel):
    model_config = ConfigDict(frozen=True)

    service_name: str = "shelfwise-api"
    environment: str = "local"
    log_level: str = "INFO"

    inventory_base_url: str = "http://inventory.internal/v2"
    payments_base_url: str = "http://payments.internal/v1"
    mail_base_url: str = "http://mail.internal/v1"
    upstream_timeout_seconds: float = Field(default=2.0, gt=0)

    currency: str = "USD"
    delivery_fee_cents: int = Field(default=499, ge=0)
    free_delivery_threshold_cents: int = Field(default=5000, ge=0)

    payment_attempts: int = Field(default=3, ge=1, le=5)
    payment_retry_backoff_seconds: float = Field(default=0.2, ge=0)


@lru_cache
def get_settings() -> Settings:
    return Settings(
        environment=os.environ.get("SHELFWISE_ENV", "local"),
        log_level=os.environ.get("SHELFWISE_LOG_LEVEL", "INFO"),
    )
