"""C4CAdapter interface, MockC4CAdapter (HTTP + retries + idempotency), and RealC4CAdapter stub (REQ-TECH-07, REQ-DUP-01)."""

from __future__ import annotations

import asyncio
import time
from abc import ABC, abstractmethod
from typing import Any
import httpx

from backend.config.loader import get_settings


class C4CError(Exception):
    """Raised when C4C operations fail after configured retries."""


class C4CAdapter(ABC):
    @abstractmethod
    async def create_sr(self, payload: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        """Create a Service Request with Idempotency-Key = <interaction_id>:<request_seq>."""

    @abstractmethod
    async def update_sr(self, sr_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        """Patch an existing Service Request (notes, related SRs, flags, priority)."""

    @abstractmethod
    async def query_srs(
        self,
        customer: str | None = None,
        status: str | None = None,
        service_category: str | None = None,
        incident_category: str | None = None,
        created_after: str | None = None,
    ) -> list[dict[str, Any]]:
        """Query Service Requests."""

    @abstractmethod
    async def get_sr(self, sr_id: str) -> dict[str, Any]:
        """Get a single Service Request by ID."""


class MockC4CAdapter(C4CAdapter):
    """HTTP adapter talking to the separate Mock SAP C4C service with exponential-backoff retries."""

    def __init__(
        self,
        base_url: str | None = None,
        max_retries: int = 3,
        backoff_base_seconds: float = 0.2,
        transport: httpx.AsyncBaseTransport | None = None,
    ) -> None:
        self.base_url = (base_url or get_settings().mock_c4c_url).rstrip("/")
        self.max_retries = max_retries
        self.backoff_base_seconds = backoff_base_seconds
        self.transport = transport

    def _client(self) -> httpx.AsyncClient:
        return httpx.AsyncClient(base_url=self.base_url, timeout=10.0, transport=self.transport)

    async def create_sr(self, payload: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        last_exc: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                async with self._client() as client:
                    resp = await client.post(
                        "/sap/c4c/odata/v1/servicerequests",
                        json=payload,
                        headers={"Idempotency-Key": idempotency_key},
                    )
                    resp.raise_for_status()
                    return resp.json()
            except Exception as exc:
                last_exc = exc
                if attempt < self.max_retries - 1:
                    await asyncio.sleep(self.backoff_base_seconds * (2**attempt))
        raise C4CError(f"C4C create_sr failed after {self.max_retries} attempts: {last_exc}")

    async def update_sr(self, sr_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        try:
            async with self._client() as client:
                resp = await client.patch(f"/sap/c4c/odata/v1/servicerequests/{sr_id}", json=patch)
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            raise C4CError(f"C4C update_sr failed for {sr_id}: {exc}") from exc

    async def query_srs(
        self,
        customer: str | None = None,
        status: str | None = None,
        service_category: str | None = None,
        incident_category: str | None = None,
        created_after: str | None = None,
    ) -> list[dict[str, Any]]:
        params: dict[str, str] = {}
        if customer:
            params["customer"] = customer
        if status:
            params["status"] = status
        if service_category:
            params["serviceCategory"] = service_category
        if incident_category:
            params["incidentCategory"] = incident_category
        if created_after:
            params["createdAfter"] = created_after
        try:
            async with self._client() as client:
                resp = await client.get("/sap/c4c/odata/v1/servicerequests", params=params)
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            raise C4CError(f"C4C query_srs failed: {exc}") from exc

    async def get_sr(self, sr_id: str) -> dict[str, Any]:
        try:
            async with self._client() as client:
                resp = await client.get(f"/sap/c4c/odata/v1/servicerequests/{sr_id}")
                resp.raise_for_status()
                return resp.json()
        except Exception as exc:
            raise C4CError(f"C4C get_sr failed for {sr_id}: {exc}") from exc


class RealC4CAdapter(C4CAdapter):
    """Production SAP C4C adapter stub (REQ-TECH-07).

    In production, all SAP C4C traffic MUST go through HAVI's Boomi integration API
    (a mandatory client architecture rule). This adapter will target the Boomi endpoint,
    not SAP C4C directly, and pass `interaction_id` as the idempotency key.
    """

    async def create_sr(self, payload: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        raise NotImplementedError("RealC4CAdapter must target Boomi API in production (REQ-TECH-07).")

    async def update_sr(self, sr_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError("RealC4CAdapter must target Boomi API in production (REQ-TECH-07).")

    async def query_srs(self, **kwargs: Any) -> list[dict[str, Any]]:
        raise NotImplementedError("RealC4CAdapter must target Boomi API in production (REQ-TECH-07).")

    async def get_sr(self, sr_id: str) -> dict[str, Any]:
        raise NotImplementedError("RealC4CAdapter must target Boomi API in production (REQ-TECH-07).")
