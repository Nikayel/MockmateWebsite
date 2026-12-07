"""Simulated transactional mail service."""

import json
from typing import Any

import httpx


class MailService:
    def __init__(self) -> None:
        self.outbox: list[dict[str, Any]] = []
        self._failures = 0

    def fail_next(self, times: int = 1) -> None:
        """Answer the next `times` sends with 503."""
        self._failures += times

    def handle(self, request: httpx.Request) -> httpx.Response:
        if request.method != "POST" or request.url.path != "/v1/messages":
            return httpx.Response(404, json={"error": {"code": "not_found"}})
        if self._failures:
            self._failures -= 1
            return httpx.Response(503, json={"error": {"code": "unavailable"}})
        message = json.loads(request.content)
        message["id"] = f"msg_{len(self.outbox) + 1:05d}"
        self.outbox.append(message)
        return httpx.Response(202, json={"id": message["id"]})
