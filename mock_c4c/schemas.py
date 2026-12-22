"""Pydantic schemas for Mock SAP C4C REST API (REQ-C4C-01..03)."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal
from pydantic import BaseModel, Field


class SRNote(BaseModel):
    timestamp: str
    author: str
    text: str


class ServiceRequestCreate(BaseModel):
    customer_id: str
    is_dummy_customer: bool = False
    dummy_captured_details: dict[str, Any] = Field(default_factory=dict)
    service_category: str
    incident_category: str
    cause_category: str
    subject: str
    summary: str
    priority: Literal["LOW", "NORMAL", "HIGH", "URGENT"] = "NORMAL"
    status: Literal["OPEN", "IN_PROGRESS", "CLOSED"] = "OPEN"
    channel: str = "PHONE"
    origin: str = "AI_AGENT"
    routing_queue: str = "CUSTOMER_SERVICE"
    owner_team: str = "Customer Service"
    interaction_id: str
    related_sr_ids: list[str] = Field(default_factory=list)
    duplicate_of_sr_id: str | None = None
    handover_reason: str | None = None
    flag_unconfirmed: bool = False
    flag_callback_required: bool = False
    flag_unsupported_intent: bool = False
    lookups_performed: dict[str, Any] = Field(default_factory=dict)
    transcript_ref: str | None = None
    notes: list[SRNote] = Field(default_factory=list)
    market: str
    language: str


class ServiceRequestUpdate(BaseModel):
    append_note: SRNote | None = None
    add_related_sr_id: str | None = None
    priority: Literal["LOW", "NORMAL", "HIGH", "URGENT"] | None = None
    status: Literal["OPEN", "IN_PROGRESS", "CLOSED"] | None = None
    flag_unconfirmed: bool | None = None
    flag_callback_required: bool | None = None
    flag_unsupported_intent: bool | None = None
    customer_id: str | None = None
    is_dummy_customer: bool | None = None


class ServiceRequestOut(BaseModel):
    id: str
    customer_id: str
    is_dummy_customer: bool
    dummy_captured_details: dict[str, Any]
    service_category: str
    incident_category: str
    cause_category: str
    subject: str
    summary: str
    priority: str
    status: str
    channel: str
    origin: str
    routing_queue: str
    owner_team: str
    interaction_id: str
    related_sr_ids: list[str]
    duplicate_of_sr_id: str | None
    handover_reason: str | None
    flag_unconfirmed: bool
    flag_callback_required: bool
    flag_unsupported_intent: bool
    lookups_performed: dict[str, Any]
    transcript_ref: str
    notes: list[SRNote]
    market: str
    language: str
    created_at: datetime
    updated_at: datetime


class FaultConfig(BaseModel):
    create_fails: bool = False
    update_fails: bool = False
    query_fails: bool = False
    latency_ms: int = 0
