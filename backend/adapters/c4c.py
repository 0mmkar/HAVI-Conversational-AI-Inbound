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


class ODataC4CAdapter(C4CAdapter):
    """SAP C4C OData v1 (c4codataapi) adapter targeting HAVI_SAP_C4C_Mock (REQ-C4C-01..03)."""

    PRIO_TO_C4C = {"URGENT": "1", "HIGH": "2", "NORMAL": "3", "LOW": "7"}
    C4C_TO_PRIO = {"1": "URGENT", "2": "HIGH", "3": "NORMAL", "7": "LOW"}
    STATUS_TO_C4C = {"OPEN": "1", "IN_PROGRESS": "2", "CLOSED": "5"}
    C4C_TO_STATUS = {"1": "OPEN", "2": "IN_PROGRESS", "3": "IN_PROGRESS", "4": "CLOSED", "5": "CLOSED"}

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

    def _from_odata(self, t: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": t.get("ID", ""),
            "customer_id": t.get("BuyerPartyID", ""),
            "is_dummy_customer": bool(t.get("Z_IsDummyCustomer", False)),
            "dummy_captured_details": t.get("Z_DummyCapturedDetails", {}),
            "service_category": t.get("ServiceIssueCategoryID", ""),
            "incident_category": t.get("IncidentServiceIssueCategoryID", ""),
            "cause_category": t.get("CauseServiceIssueCategoryID", ""),
            "subject": t.get("Name", ""),
            "summary": t.get("Description", "") or t.get("Z_RoutingReason", ""),
            "priority": self.C4C_TO_PRIO.get(str(t.get("ServicePriorityCode", "3")), "NORMAL"),
            "status": self.C4C_TO_STATUS.get(str(t.get("ServiceRequestLifeCycleStatusCode", "1")), "OPEN"),
            "interaction_id": t.get("Z_InteractionID", ""),
            "related_sr_ids": t.get("Z_RelatedSRIDs", []),
            "duplicate_of_sr_id": t.get("Z_DuplicateOfSRID"),
            "handover_reason": t.get("Z_HandoverReason"),
            "flag_unconfirmed": bool(t.get("Z_FlagUnconfirmed", False)),
            "flag_callback_required": bool(t.get("Z_FlagCallbackRequired", False)),
            "flag_unsupported_intent": bool(t.get("Z_FlagUnsupportedIntent", False)),
            "lookups_performed": t.get("Z_LookupsPerformed", {}),
            "transcript_ref": t.get("Z_TranscriptRef", ""),
            "market": t.get("Z_Market", ""),
            "language": t.get("Z_Language", "en"),
            "created_at": t.get("CreationDateTime", ""),
            "updated_at": t.get("LastChangeDateTime", ""),
            "notes": t.get("ServiceRequestTextCollection", []),
        }

    async def create_sr(self, payload: dict[str, Any], idempotency_key: str) -> dict[str, Any]:
        odata_body = {
            "Name": payload.get("subject", "HAVI Service Request"),
            "Description": payload.get("summary", ""),
            "BuyerPartyID": payload.get("customer_id", ""),
            "Z_StoreNumber": payload.get("customer_id", ""),
            "ServicePriorityCode": self.PRIO_TO_C4C.get(payload.get("priority", "NORMAL"), "3"),
            "ServiceIssueCategoryID": payload.get("service_category", ""),
            "IncidentServiceIssueCategoryID": payload.get("incident_category", ""),
            "CauseServiceIssueCategoryID": payload.get("cause_category", ""),
            "DataOriginTypeCode": "ZAI",
            "Z_Market": payload.get("market", ""),
            "Z_Language": payload.get("language", "en"),
            "Z_InteractionID": payload.get("interaction_id", ""),
            "Z_IsDummyCustomer": bool(payload.get("is_dummy_customer", False)),
            "Z_DummyCapturedDetails": payload.get("dummy_captured_details", {}),
            "Z_RelatedSRIDs": payload.get("related_sr_ids", []),
            "Z_DuplicateOfSRID": payload.get("duplicate_of_sr_id"),
            "Z_HandoverReason": payload.get("handover_reason"),
            "Z_FlagUnconfirmed": bool(payload.get("flag_unconfirmed", False)),
            "Z_FlagCallbackRequired": bool(payload.get("flag_callback_required", False)),
            "Z_FlagUnsupportedIntent": bool(payload.get("flag_unsupported_intent", False)),
            "Z_LookupsPerformed": payload.get("lookups_performed", {}),
            "Z_TranscriptRef": payload.get("transcript_ref", payload.get("interaction_id", "")),
            "Z_RoutingReason": payload.get("summary", ""),
        }
        last_exc: Exception | None = None
        for attempt in range(self.max_retries):
            try:
                async with self._client() as client:
                    resp = await client.post(
                        "/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection",
                        json=odata_body,
                        headers={"Idempotency-Key": idempotency_key, "x-caller-agent": "AI_AGENT"},
                    )
                    resp.raise_for_status()
                    return self._from_odata(resp.json()["d"]["results"])
            except Exception as exc:
                last_exc = exc
                if attempt < self.max_retries - 1:
                    await asyncio.sleep(self.backoff_base_seconds * (2**attempt))
        raise C4CError(f"OData create_sr failed after {self.max_retries} attempts: {last_exc}")

    async def update_sr(self, sr_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        odata_patch: dict[str, Any] = {}
        if "append_note" in patch and patch["append_note"]:
            odata_patch["NewInteractionText"] = patch["append_note"].get("text", "")
        if "flag_callback_required" in patch:
            odata_patch["Z_FlagCallbackRequired"] = bool(patch["flag_callback_required"])
        if "flag_unconfirmed" in patch:
            odata_patch["Z_FlagUnconfirmed"] = bool(patch["flag_unconfirmed"])
        if "priority" in patch:
            odata_patch["ServicePriorityCode"] = self.PRIO_TO_C4C.get(patch["priority"], "3")
        if "status" in patch:
            odata_patch["ServiceRequestLifeCycleStatusCode"] = self.STATUS_TO_C4C.get(patch["status"], "1")
        try:
            async with self._client() as client:
                resp = await client.patch(
                    f"/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('{sr_id}')",
                    json=odata_patch,
                    headers={"x-caller-agent": "AI_AGENT"},
                )
                resp.raise_for_status()
                return self._from_odata(resp.json()["d"]["results"])
        except Exception as exc:
            raise C4CError(f"OData update_sr failed for {sr_id}: {exc}") from exc

    async def query_srs(
        self,
        customer: str | None = None,
        status: str | None = None,
        service_category: str | None = None,
        incident_category: str | None = None,
        created_after: str | None = None,
    ) -> list[dict[str, Any]]:
        filters: list[str] = []
        if customer:
            filters.append(f"BuyerPartyID eq '{customer}'")
        if status and status in self.STATUS_TO_C4C:
            filters.append(f"ServiceRequestLifeCycleStatusCode eq '{self.STATUS_TO_C4C[status]}'")
        if service_category:
            filters.append(f"ServiceIssueCategoryID eq '{service_category}'")
        if incident_category:
            filters.append(f"IncidentServiceIssueCategoryID eq '{incident_category}'")
        params = {"$filter": " and ".join(filters)} if filters else {}
        try:
            async with self._client() as client:
                resp = await client.get(
                    "/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection",
                    params=params,
                    headers={"x-caller-agent": "AI_AGENT"},
                )
                resp.raise_for_status()
                items = [self._from_odata(t) for t in resp.json().get("d", {}).get("results", [])]
                if created_after:
                    items = [i for i in items if (i.get("created_at") or "") >= created_after]
                return items
        except Exception as exc:
            raise C4CError(f"OData query_srs failed: {exc}") from exc

    async def get_sr(self, sr_id: str) -> dict[str, Any]:
        try:
            async with self._client() as client:
                resp = await client.get(
                    f"/sap/c4c/odata/v1/c4codataapi/ServiceRequestCollection('{sr_id}')",
                    headers={"x-caller-agent": "AI_AGENT"},
                )
                resp.raise_for_status()
                return self._from_odata(resp.json()["d"]["results"])
        except Exception as exc:
            raise C4CError(f"OData get_sr failed for {sr_id}: {exc}") from exc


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
