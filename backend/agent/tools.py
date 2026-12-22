"""Agent Tool Layer with code-enforced business gates (REQ-ARCH-01, REQ-ARCH-04, REQ-SEC-02)."""

from __future__ import annotations

from datetime import date, datetime
from typing import Any

from backend.adapters.c4c import C4CAdapter, C4CError
from backend.adapters.clock import Clock
from backend.adapters.events import EventPublisher
from backend.adapters.handover import HandoverAdapter, HandoverResult
from backend.config.models import MarketHolidaysConfig
from backend.repositories.havi_repos import (
    AssortmentRepo,
    CustomerRepo,
    FAQRepo,
    OrderRepo,
    RoutePlanRepo,
)


class ToolGuardError(PermissionError):
    """Raised when a business gate blocks a tool call."""


class AgentToolBox:
    """Exposes the 11 approved tools; all read-only except sr_create and sr_update."""

    ALLOWED_WRITE_TOOLS = {"sr_create", "sr_update"}

    def __init__(
        self,
        customer_repo: CustomerRepo,
        route_repo: RoutePlanRepo,
        assortment_repo: AssortmentRepo,
        order_repo: OrderRepo,
        faq_repo: FAQRepo,
        c4c_adapter: C4CAdapter,
        handover_adapter: HandoverAdapter,
        event_publisher: EventPublisher,
        clock_adapter: Clock,
    ) -> None:
        self._customers = customer_repo
        self._routes = route_repo
        self._assortment = assortment_repo
        self._orders = order_repo
        self._faq = faq_repo
        self._c4c = c4c_adapter
        self._handover = handover_adapter
        self._events = event_publisher
        self._clock = clock_adapter

    def customer_lookup(
        self,
        *,
        phone: str | None = None,
        sap_customer_number: str | None = None,
        query: str | None = None,
        market: str | None = None,
    ) -> list[dict[str, Any]]:
        if sap_customer_number:
            c = self._customers.find_by_number(sap_customer_number)
            return [c] if c else []
        if phone:
            return self._customers.find_by_phone(phone, market=market)
        if query and market:
            return self._customers.search_by_alias_or_address(query, market=market)
        return []

    def route_plan_lookup(
        self,
        *,
        customer_number: str,
        holidays: MarketHolidaysConfig,
        target_date: date | None = None,
        from_date: date | None = None,
    ) -> dict[str, Any]:
        if target_date:
            return self._routes.is_delivery_day(customer_number, target_date, holidays)
        nxt = self._routes.get_next_planned_delivery(
            customer_number, from_date or date.today(), holidays
        )
        return nxt or {"found": False}

    def assortment_lookup(
        self, *, customer_number: str, query_name: str, language: str
    ) -> dict[str, Any]:
        return self._assortment.check_product_for_customer(customer_number, query_name, language)

    def order_lookup(
        self, *, customer_number: str, order_lookup_approved: bool
    ) -> list[dict[str, Any]]:
        if not order_lookup_approved:
            raise ToolGuardError("order_lookup is not approved for this intent (REQ-INT-03).")
        return self._orders.get_orders_for_customer(customer_number)

    def faq_lookup(self, *, market: str, query: str) -> dict[str, Any] | None:
        return self._faq.lookup(market, query)

    async def sr_query(
        self,
        *,
        customer: str | None = None,
        status: str | None = None,
        service_category: str | None = None,
        incident_category: str | None = None,
        created_after: str | None = None,
    ) -> list[dict[str, Any]]:
        return await self._c4c.query_srs(
            customer=customer,
            status=status,
            service_category=service_category,
            incident_category=incident_category,
            created_after=created_after,
        )

    async def sr_create(
        self,
        *,
        payload: dict[str, Any],
        idempotency_key: str,
        identification_status: str,
        readback_status: str,
    ) -> dict[str, Any]:
        # REQ-ARCH-01: Hard code-enforced business gates
        if identification_status not in {"CONFIRMED", "DUMMY"}:
            raise ToolGuardError(
                f"Cannot create SR: identification_status={identification_status} must be CONFIRMED or DUMMY."
            )
        if readback_status not in {"CONFIRMED", "FAILED_MAX", "BYPASSED_FOR_HUMAN_OR_ABANDON"}:
            raise ToolGuardError(
                f"Cannot create SR: readback_status={readback_status} is not confirmed/terminal."
            )
        return await self._c4c.create_sr(payload=payload, idempotency_key=idempotency_key)

    async def sr_update(self, *, sr_id: str, patch: dict[str, Any]) -> dict[str, Any]:
        # REQ-SR-07: Agent never closes an SR
        if patch.get("status") == "CLOSED":
            raise ToolGuardError("Agent is forbidden from closing Service Requests (REQ-SR-07).")
        return await self._c4c.update_sr(sr_id=sr_id, patch=patch)

    def handover(
        self,
        *,
        payload: dict[str, Any],
        simulate_failure: bool = False,
        failure_probability: float = 0.0,
    ) -> HandoverResult:
        return self._handover.transfer(
            payload=payload,
            simulate_failure=simulate_failure,
            failure_probability=failure_probability,
        )

    def publish_event(
        self,
        *,
        event_type: str,
        interaction_id: str,
        market: str,
        state: str,
        payload: dict[str, Any] | None = None,
    ) -> str:
        return self._events.publish(
            event_type=event_type,
            interaction_id=interaction_id,
            market=market,
            state=state,
            payload=payload,
        )

    def clock(self, tz_name: str = "UTC") -> datetime:
        return self._clock.now(tz_name)
