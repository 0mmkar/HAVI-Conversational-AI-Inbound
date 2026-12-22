"""Read-only repository interfaces and implementations for HAVI data (REQ-TECH-03, REQ-SEC-03)."""

from __future__ import annotations

import json
import re
from abc import ABC, abstractmethod
from datetime import date, timedelta
from typing import Any
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from backend.config.models import FAQConfig, MarketHolidaysConfig
from backend.repositories.havi_models import (
    ContactPersonORM,
    CustomerAssortmentORM,
    CustomerORM,
    ProductORM,
    RoutePlanORM,
    SalesOrderLineORM,
    SalesOrderORM,
)


def _normalize_phone(phone: str) -> str:
    return re.sub(r"[\s\-\(\)]+", "", phone or "").strip()


class CustomerRepo(ABC):
    @abstractmethod
    def find_by_phone(self, phone: str, market: str | None = None) -> list[dict[str, Any]]: ...

    @abstractmethod
    def find_by_number(self, sap_customer_number: str) -> dict[str, Any] | None: ...

    @abstractmethod
    def search_by_alias_or_address(
        self, query: str, market: str, city: str | None = None
    ) -> list[dict[str, Any]]: ...

    @abstractmethod
    def get_all_contact_names(self) -> set[str]: ...


class SQLiteCustomerRepo(CustomerRepo):
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def _to_dict(self, c: CustomerORM, contacts: list[ContactPersonORM]) -> dict[str, Any]:
        return {
            "sap_customer_number": c.sap_customer_number,
            "alias": c.alias,
            "name": c.name,
            "street": c.street,
            "house_number": c.house_number,
            "postcode": c.postcode,
            "city": c.city,
            "market": c.market,
            "phone": c.phone,
            "active": c.active,
            "delivery_dc_id": c.delivery_dc_id,
            "edge_case_tag": c.edge_case_tag,
            "contact_persons": [
                {"name": cp.name, "role": cp.role, "mobile": cp.mobile, "email": cp.email}
                for cp in contacts
            ],
        }

    def find_by_phone(self, phone: str, market: str | None = None) -> list[dict[str, Any]]:
        norm = _normalize_phone(phone)
        if not norm:
            return []
        with self._sf() as db:
            stmt = select(CustomerORM)
            if market:
                stmt = stmt.where(CustomerORM.market == market)
            rows = db.scalars(stmt).all()
            matches = [r for r in rows if _normalize_phone(r.phone) == norm]
            return [self._to_dict(m, m.contacts) for m in matches]

    def find_by_number(self, sap_customer_number: str) -> dict[str, Any] | None:
        num = sap_customer_number.strip().upper()
        with self._sf() as db:
            c = db.get(CustomerORM, num)
            if not c:
                return None
            return self._to_dict(c, c.contacts)

    def search_by_alias_or_address(
        self, query: str, market: str, city: str | None = None
    ) -> list[dict[str, Any]]:
        q = query.lower().strip()
        if not q:
            return []
        with self._sf() as db:
            stmt = select(CustomerORM).where(CustomerORM.market == market)
            if city:
                stmt = stmt.where(CustomerORM.city.ilike(f"%{city}%"))
            rows = db.scalars(stmt).all()
            results = []
            for r in rows:
                hay = f"{r.alias} {r.name} {r.street} {r.house_number} {r.city} {r.postcode}".lower()
                if q in hay or all(tok in hay for tok in q.split() if len(tok) > 2):
                    results.append(self._to_dict(r, r.contacts))
            return results[:10]

    def get_all_contact_names(self) -> set[str]:
        with self._sf() as db:
            names = db.scalars(select(ContactPersonORM.name)).all()
            return set(names)


class RoutePlanRepo(ABC):
    @abstractmethod
    def get_routes_for_customer(self, customer_number: str) -> list[dict[str, Any]]: ...

    @abstractmethod
    def is_delivery_day(
        self, customer_number: str, target_date: date, holidays: MarketHolidaysConfig
    ) -> dict[str, Any]: ...

    @abstractmethod
    def get_next_planned_delivery(
        self, customer_number: str, from_date: date, holidays: MarketHolidaysConfig
    ) -> dict[str, Any] | None: ...


class SQLiteRoutePlanRepo(RoutePlanRepo):
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def get_routes_for_customer(self, customer_number: str) -> list[dict[str, Any]]:
        with self._sf() as db:
            rows = db.scalars(
                select(RoutePlanORM).where(RoutePlanORM.customer_number == customer_number)
            ).all()
            return [
                {
                    "weekday": r.weekday,
                    "window_start": r.window_start,
                    "window_end": r.window_end,
                    "dc_id": r.dc_id,
                    "route_id": r.route_id,
                    "truck_slot": r.truck_slot,
                }
                for r in rows
            ]

    def is_delivery_day(
        self, customer_number: str, target_date: date, holidays: MarketHolidaysConfig
    ) -> dict[str, Any]:
        holiday_dates = {h.date for h in holidays.holidays}
        if target_date.isoformat() in holiday_dates:
            return {"is_delivery_day": False, "reason": "holiday", "date": target_date.isoformat()}
        routes = self.get_routes_for_customer(customer_number)
        wd = target_date.weekday()
        for r in routes:
            if r["weekday"] == wd:
                return {
                    "is_delivery_day": True,
                    "date": target_date.isoformat(),
                    "window": f"{r['window_start']}-{r['window_end']}",
                    "dc_id": r["dc_id"],
                    "route_id": r["route_id"],
                }
        return {"is_delivery_day": False, "reason": "not_scheduled", "date": target_date.isoformat()}

    def get_next_planned_delivery(
        self, customer_number: str, from_date: date, holidays: MarketHolidaysConfig
    ) -> dict[str, Any] | None:
        holiday_dates = {h.date for h in holidays.holidays}
        routes = self.get_routes_for_customer(customer_number)
        if not routes:
            return None
        by_wd = {r["weekday"]: r for r in routes}
        for offset in range(0, 21):
            candidate = from_date + timedelta(days=offset)
            if candidate.isoformat() in holiday_dates:
                continue
            wd = candidate.weekday()
            if wd in by_wd:
                r = by_wd[wd]
                return {
                    "date": candidate.isoformat(),
                    "window": f"{r['window_start']}-{r['window_end']}",
                    "dc_id": r["dc_id"],
                    "route_id": r["route_id"],
                }
        return None


class AssortmentRepo(ABC):
    @abstractmethod
    def check_product_for_customer(
        self, customer_number: str, query_name: str, language: str
    ) -> dict[str, Any]: ...


class SQLiteAssortmentRepo(AssortmentRepo):
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def check_product_for_customer(
        self, customer_number: str, query_name: str, language: str
    ) -> dict[str, Any]:
        q = query_name.lower().strip()
        with self._sf() as db:
            products = db.scalars(select(ProductORM)).all()
            matched_product: ProductORM | None = None
            for p in products:
                names = json.loads(p.localized_names_json or "{}")
                all_names = " ".join(names.values()).lower() + " " + p.material_number.lower()
                if q in all_names:
                    matched_product = p
                    break
            if not matched_product:
                return {"found": False, "in_assortment": False, "discontinued": False, "query": query_name}

            in_assort = db.scalar(
                select(CustomerAssortmentORM).where(
                    CustomerAssortmentORM.customer_number == customer_number,
                    CustomerAssortmentORM.material_number == matched_product.material_number,
                )
            )
            names = json.loads(matched_product.localized_names_json or "{}")
            return {
                "found": True,
                "material_number": matched_product.material_number,
                "localized_name": names.get(language, next(iter(names.values()), "")),
                "category": matched_product.category,
                "unit": matched_product.unit,
                "pack_size": matched_product.pack_size,
                "discontinued": matched_product.discontinued,
                "in_assortment": bool(in_assort) and not matched_product.discontinued,
            }


class OrderRepo(ABC):
    @abstractmethod
    def get_orders_for_customer(self, customer_number: str) -> list[dict[str, Any]]: ...


class SQLiteOrderRepo(OrderRepo):
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def get_orders_for_customer(self, customer_number: str) -> list[dict[str, Any]]:
        with self._sf() as db:
            orders = db.scalars(
                select(SalesOrderORM)
                .where(SalesOrderORM.customer_number == customer_number)
                .order_by(SalesOrderORM.delivery_date.desc())
            ).all()
            return [
                {
                    "order_number": o.order_number,
                    "delivery_date": o.delivery_date,
                    "status": o.status,
                    "lines": [
                        {
                            "material_number": ln.material_number,
                            "quantity": ln.quantity,
                            "unit": ln.unit,
                        }
                        for ln in o.lines
                    ],
                }
                for o in orders
            ]


class FAQRepo:
    def __init__(self, faq_configs: dict[str, FAQConfig]) -> None:
        self._faqs = faq_configs

    def lookup(self, market: str, query: str) -> dict[str, Any] | None:
        cfg = self._faqs.get(market.upper())
        if not cfg:
            return None
        q = query.lower().strip()
        for entry in cfg.entries:
            if entry.example_only:
                continue
            if any(pat.lower() in q for pat in entry.question_patterns):
                return {"id": entry.id, "answer": entry.answer}
        return None
