"""HandoverAdapter interface and local CS live-queue simulation (REQ-HO-03..06)."""

from __future__ import annotations

import json
import random
from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any
from sqlalchemy.orm import Session, sessionmaker

from backend.repositories.runtime_models import HandoverQueueORM


@dataclass
class HandoverResult:
    succeeded: bool
    queue_id: str
    team_name: str
    error: str | None = None


class HandoverAdapter(ABC):
    @abstractmethod
    def transfer(
        self,
        payload: dict[str, Any],
        simulate_failure: bool = False,
        failure_probability: float = 0.0,
    ) -> HandoverResult:
        """Execute handover to human CS queue."""


class LocalHandoverAdapter(HandoverAdapter):
    """Puts handover payload into local handover_queue table for back-office screen-pop simulation."""

    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._session_factory = session_factory

    def transfer(
        self,
        payload: dict[str, Any],
        simulate_failure: bool = False,
        failure_probability: float = 0.0,
    ) -> HandoverResult:
        queue_id = payload.get("queue_id", "CUSTOMER_SERVICE")
        team_name = payload.get("team_name", "Customer Service")

        if simulate_failure or (failure_probability > 0.0 and random.random() < failure_probability):
            return HandoverResult(
                succeeded=False,
                queue_id=queue_id,
                team_name=team_name,
                error="Simulated transfer failure",
            )

        with self._session_factory() as db:
            db.add(
                HandoverQueueORM(
                    interaction_id=payload["interaction_id"],
                    market=payload["market"],
                    queue_id=queue_id,
                    team_name=team_name,
                    sr_ids_json=json.dumps(payload.get("sr_ids", [])),
                    customer_id=payload.get("customer_id"),
                    is_dummy_customer=bool(payload.get("is_dummy_customer", False)),
                    intent=payload.get("intent"),
                    priority=payload.get("priority", "NORMAL"),
                    handover_reason=payload.get("handover_reason", "UNSPECIFIED"),
                    summary=payload.get("summary", ""),
                    transcript_ref=payload.get("transcript_ref", payload["interaction_id"]),
                    status="WAITING",
                )
            )
            db.commit()

        return HandoverResult(succeeded=True, queue_id=queue_id, team_name=team_name)
