"""Retry helper for calls to upstream services."""

import asyncio
import logging
from collections.abc import Awaitable, Callable
from typing import TypeVar

T = TypeVar("T")

logger = logging.getLogger("shelfwise.retry")


async def retry_async(
    operation: Callable[[], Awaitable[T]],
    *,
    attempts: int,
    backoff_seconds: float,
    retry_on: tuple[type[Exception], ...],
    label: str,
) -> T:
    """Await `operation()` up to `attempts` times with exponential backoff.

    Only exceptions listed in `retry_on` are retried; anything else propagates
    immediately. The last failure is re-raised once attempts run out.
    """
    if attempts < 1:
        raise ValueError("attempts must be at least 1")
    for attempt in range(1, attempts + 1):
        try:
            return await operation()
        except retry_on as exc:
            if attempt == attempts:
                logger.error("%s failed after %d attempts: %s", label, attempts, exc)
                raise
            logger.warning("%s failed: %s, retrying (%d/%d)", label, exc, attempt, attempts)
            await asyncio.sleep(backoff_seconds * 2 ** (attempt - 1))
    raise AssertionError("unreachable")
