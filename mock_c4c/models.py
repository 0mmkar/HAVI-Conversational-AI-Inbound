"""SQLAlchemy 2.x models for Mock SAP C4C database (c4c_mock.db, REQ-C4C-02)."""

from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Integer, String, Text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class C4CBase(DeclarativeBase):
    pass


class C4CCustomerORM(C4CBase):
    __tablename__ = "c4c_customers"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    market: Mapped[str] = mapped_column(String(4), index=True)
    name: Mapped[str] = mapped_column(String(255))
    is_dummy: Mapped[bool] = mapped_column(Boolean, default=False)


class C4CQueueORM(C4CBase):
    __tablename__ = "c4c_queues"

    queue_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    market: Mapped[str] = mapped_column(String(4), index=True)
    queue_type: Mapped[str] = mapped_column(String(64))
    team_name: Mapped[str] = mapped_column(String(128))


class ServiceRequestORM(C4CBase):
    __tablename__ = "service_requests"

    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    idempotency_key: Mapped[str] = mapped_column(String(128), unique=True, index=True)
    customer_id: Mapped[str] = mapped_column(String(32), index=True)
    is_dummy_customer: Mapped[bool] = mapped_column(Boolean, default=False)
    dummy_captured_details_json: Mapped[str] = mapped_column(Text, default="{}")
    service_category: Mapped[str] = mapped_column(String(64), index=True)
    incident_category: Mapped[str] = mapped_column(String(64), index=True)
    cause_category: Mapped[str] = mapped_column(String(64))
    subject: Mapped[str] = mapped_column(String(255))
    summary: Mapped[str] = mapped_column(Text)
    priority: Mapped[str] = mapped_column(String(16), default="NORMAL")
    status: Mapped[str] = mapped_column(String(16), default="OPEN", index=True)
    channel: Mapped[str] = mapped_column(String(16), default="PHONE")
    origin: Mapped[str] = mapped_column(String(32), default="AI_AGENT")
    routing_queue: Mapped[str] = mapped_column(String(64))
    owner_team: Mapped[str] = mapped_column(String(128))
    interaction_id: Mapped[str] = mapped_column(String(64), index=True)
    related_sr_ids_json: Mapped[str] = mapped_column(Text, default="[]")
    duplicate_of_sr_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    handover_reason: Mapped[str | None] = mapped_column(String(64), nullable=True)
    flag_unconfirmed: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_callback_required: Mapped[bool] = mapped_column(Boolean, default=False)
    flag_unsupported_intent: Mapped[bool] = mapped_column(Boolean, default=False)
    lookups_performed_json: Mapped[str] = mapped_column(Text, default="{}")
    transcript_ref: Mapped[str] = mapped_column(String(64))
    notes_json: Mapped[str] = mapped_column(Text, default="[]")
    market: Mapped[str] = mapped_column(String(4), index=True)
    language: Mapped[str] = mapped_column(String(4))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
