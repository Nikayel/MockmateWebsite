"""Domain errors and the JSON error envelope."""

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse


class ShelfwiseError(Exception):
    status_code = 500
    code = "internal_error"

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class NotFoundError(ShelfwiseError):
    status_code = 404
    code = "not_found"


class OutOfStockError(ShelfwiseError):
    status_code = 409
    code = "out_of_stock"


class PaymentFailedError(ShelfwiseError):
    status_code = 402
    code = "payment_failed"


class UpstreamUnavailableError(ShelfwiseError):
    status_code = 503
    code = "upstream_unavailable"


async def _handle_shelfwise_error(request: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, ShelfwiseError)
    return JSONResponse(
        status_code=exc.status_code,
        content={"error": {"code": exc.code, "message": exc.message}},
    )


def register_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(ShelfwiseError, _handle_shelfwise_error)
