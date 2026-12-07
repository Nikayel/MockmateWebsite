from fastapi import APIRouter

from app.api import catalog, checkout, orders, webhooks

api_router = APIRouter()
api_router.include_router(catalog.router)
api_router.include_router(orders.router)
api_router.include_router(checkout.router)
api_router.include_router(webhooks.router)
