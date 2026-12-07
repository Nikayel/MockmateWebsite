"""Logging setup and the access log middleware."""

import logging

from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.config import Settings

LOG_FORMAT = "%(asctime)s %(levelname)-8s [%(name)s] %(message)s"
_CONSOLE_HANDLER = "shelfwise-console"

access_logger = logging.getLogger("shelfwise.access")


def configure_logging(settings: Settings) -> None:
    """Send application logs to stderr in the same shape uvicorn uses in production."""
    root = logging.getLogger()
    if not any(handler.get_name() == _CONSOLE_HANDLER for handler in root.handlers):
        handler = logging.StreamHandler()
        handler.set_name(_CONSOLE_HANDLER)
        handler.setFormatter(logging.Formatter(LOG_FORMAT))
        root.addHandler(handler)
    logging.getLogger("shelfwise").setLevel(settings.log_level)


class AccessLogMiddleware:
    """One access log line per HTTP request, including requests that raise."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        status_code = 500

        async def send_with_status(message: Message) -> None:
            nonlocal status_code
            if message["type"] == "http.response.start":
                status_code = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, send_with_status)
        finally:
            host, port = scope.get("client") or ("-", 0)
            path = scope["path"]
            if scope.get("query_string"):
                path = f"{path}?{scope['query_string'].decode('latin-1')}"
            access_logger.info(
                '%s:%s - "%s %s HTTP/%s" %d',
                host,
                port,
                scope["method"],
                path,
                scope.get("http_version", "1.1"),
                status_code,
            )
