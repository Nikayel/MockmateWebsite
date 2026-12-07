"""Dependency providers. Routes ask for services; this module builds them."""

from dataclasses import dataclass
from typing import Annotated

import httpx
from fastapi import Depends, Request

from app.clients import UpstreamTransports
from app.clients.inventory import InventoryClient
from app.clients.mail import MailClient
from app.clients.payments import PaymentsClient
from app.config import Settings
from app.repositories.catalog import CatalogRepository
from app.repositories.orders import OrderRepository
from app.services.availability import AvailabilityService
from app.services.checkout_service import CheckoutService
from app.services.order_history import OrderHistoryService


@dataclass
class Container:
    """Long-lived objects shared by every request of one app instance."""

    settings: Settings
    catalog: CatalogRepository
    orders: OrderRepository
    inventory: InventoryClient
    payments: PaymentsClient
    mail: MailClient


def build_container(settings: Settings, transports: UpstreamTransports) -> Container:
    def http_client(base_url: str, transport: httpx.AsyncBaseTransport) -> httpx.AsyncClient:
        timeout = httpx.Timeout(settings.upstream_timeout_seconds)
        return httpx.AsyncClient(base_url=base_url, transport=transport, timeout=timeout)

    return Container(
        settings=settings,
        catalog=CatalogRepository.with_seed_data(),
        orders=OrderRepository(),
        inventory=InventoryClient(http_client(settings.inventory_base_url, transports.inventory)),
        payments=PaymentsClient(http_client(settings.payments_base_url, transports.payments)),
        mail=MailClient(http_client(settings.mail_base_url, transports.mail)),
    )


def get_container(request: Request) -> Container:
    return request.app.state.container


ContainerDep = Annotated[Container, Depends(get_container)]


def get_catalog(container: ContainerDep) -> CatalogRepository:
    return container.catalog


def get_order_history_service(container: ContainerDep) -> OrderHistoryService:
    return OrderHistoryService(container.orders)


def get_availability_service(container: ContainerDep) -> AvailabilityService:
    return AvailabilityService(container.catalog, container.inventory)


def get_checkout_service(container: ContainerDep) -> CheckoutService:
    return CheckoutService(
        settings=container.settings,
        catalog=container.catalog,
        orders=container.orders,
        inventory=container.inventory,
        payments=container.payments,
        mail=container.mail,
    )
