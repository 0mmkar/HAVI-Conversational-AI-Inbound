"""Event publisher interface and local SQLite implementation (REQ-EVT-01..03)."""

from __future__ import annotations

import json
import uuid
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any
from sqlalchemy.orm import Session, sessionmaker

from backend.adapters.pii import PIIRedactor
from backend.repositories.runtime_models import EventORM


class EventPublisher(ABC):
    @abstractmethod
    def publish(
        self,
        event_type: str,
        interaction_id: str,
        market: str,
        state: str,
        payload: dict[str, Any] | None = None,
    ) -> str:
        """Publish an event and return its event_id."""


class LocalEventPublisher(EventPublisher):
    """Writes PII-masked events to the local SQLite events table (stand-in for Event Grid -> Log Analytics)."""

    def __init__(self, session_factory: sessionmaker[Session], redactor: PIIRedactor) -> None:
        self._session_factory = session_factory
        self._redactor = redactor

    def publish(
        self,
        event_type: str,
        interaction_id: str,
        market: str,
        state: str,
        payload: dict[str, Any] | None = None,
    ) -> str:
        event_id = str(uuid.uuid4())
        masked_payload = self._redactor.redact_dict(payload or {})
        with self._session_factory() as db:
            db.add(
                EventORM(
                    event_id=event_id,
                    event_type=event_type,
                    interaction_id=interaction_id,
                    market=market,
                    timestamp=datetime.now(timezone.utc),
                    state=state,
                    payload_json=json.dumps(masked_payload, ensure_ascii=False),
                )
            )
            db.commit()
        return event_id


class CloudEventPublisherStub(EventPublisher):
    """Future plug-in point for Azure Event Grid / Log Analytics (not wired in local phase)."""

    def publish(
        self,
        event_type: str,
        interaction_id: str,
        market: str,
        state: str,
        payload: dict[str, Any] | None = None,
    ) -> str:
        raise NotImplementedError("CloudEventPublisherStub is not implemented in the local phase.")
