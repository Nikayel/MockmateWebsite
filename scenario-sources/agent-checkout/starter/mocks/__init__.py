"""Simulated upstream services for local runs and tests.

A Sandbox holds one instance of each service. Its transports plug into the
app's httpx clients, so requests go through the real client code without a
network. Tests reach into the services to inject faults and inspect calls.
"""

import httpx

from app.clients import UpstreamTransports
from mocks.inventory_service import InventoryService
from mocks.mail_service import MailService
from mocks.payments_gateway import PaymentsGateway


class Sandbox:
    def __init__(self) -> None:
        self.inventory = InventoryService()
        self.payments = PaymentsGateway()
        self.mail = MailService()

    def transports(self) -> UpstreamTransports:
        return UpstreamTransports(
            inventory=httpx.MockTransport(self.inventory.handle),
            payments=httpx.MockTransport(self.payments.handle),
            mail=httpx.MockTransport(self.mail.handle),
        )
