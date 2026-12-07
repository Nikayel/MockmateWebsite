"""Application factory. `uvicorn app.main:app` serves the module-level instance."""

from fastapi import FastAPI

from app.api import api_router
from app.clients import UpstreamTransports
from app.config import Settings, get_settings
from app.dependencies import build_container
from app.errors import register_exception_handlers
from app.logging_config import AccessLogMiddleware, configure_logging

VERSION = "2026.12.3"


def create_app(
    settings: Settings | None = None, transports: UpstreamTransports | None = None
) -> FastAPI:
    settings = settings or get_settings()
    if transports is None:
        from mocks import Sandbox

        transports = Sandbox().transports()

    app = FastAPI(title="Shelfwise API", version=VERSION)
    app.state.container = build_container(settings, transports)
    app.add_middleware(AccessLogMiddleware)
    register_exception_handlers(app)
    app.include_router(api_router)

    @app.get("/healthz", tags=["ops"])
    async def healthz() -> dict[str, str]:
        return {"status": "ok", "service": settings.service_name, "version": VERSION}

    return app


configure_logging(get_settings())
app = create_app()
