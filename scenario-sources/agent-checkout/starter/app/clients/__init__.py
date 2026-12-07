"""HTTP clients for upstream services.

Each client wraps an httpx.AsyncClient. Deployed builds use real network
transports; local runs and tests pass the simulated services from mocks/.
"""

from dataclasses import dataclass

import httpx


@dataclass(frozen=True)
class UpstreamTransports:
    inventory: httpx.AsyncBaseTransport
    payments: httpx.AsyncBaseTransport
    mail: httpx.AsyncBaseTransport
