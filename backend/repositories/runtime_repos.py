"""Runtime repositories: TranscriptStore, SessionRepo, OutboxRepo (REQ-TRN-01, REQ-TRN-02, REQ-SR-06)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any
from sqlalchemy import delete, select
from sqlalchemy.orm import Session, sessionmaker

from backend.repositories.runtime_models import OutboxORM, SessionORM, TranscriptTurnORM


class TranscriptStore:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def append_turn(
        self,
        interaction_id: str,
        market: str,
        turn_index: int,
        role: str,
        text: str,
        state: str,
        tool_calls: list[dict[str, Any]] | None = None,
        llm_output: dict[str, Any] | None = None,
        decisions: list[dict[str, Any]] | None = None,
        handover_reason: str | None = None,
    ) -> None:
        with self._sf() as db:
            db.add(
                TranscriptTurnORM(
                    interaction_id=interaction_id,
                    market=market,
                    turn_index=turn_index,
                    role=role,
                    text=text,
                    state=state,
                    tool_calls_json=json.dumps(tool_calls or [], ensure_ascii=False),
                    llm_output_json=json.dumps(llm_output or {}, ensure_ascii=False),
                    decisions_json=json.dumps(decisions or [], ensure_ascii=False),
                    handover_reason=handover_reason,
                )
            )
            db.commit()

    def get_transcript(self, interaction_id: str) -> list[dict[str, Any]]:
        with self._sf() as db:
            rows = db.scalars(
                select(TranscriptTurnORM)
                .where(TranscriptTurnORM.interaction_id == interaction_id)
                .order_by(TranscriptTurnORM.turn_index.asc(), TranscriptTurnORM.id.asc())
            ).all()
            return [
                {
                    "turn_index": r.turn_index,
                    "role": r.role,
                    "text": r.text,
                    "state": r.state,
                    "tool_calls": json.loads(r.tool_calls_json or "[]"),
                    "llm_output": json.loads(r.llm_output_json or "{}"),
                    "decisions": json.loads(r.decisions_json or "[]"),
                    "handover_reason": r.handover_reason,
                    "created_at": r.created_at.isoformat(),
                }
                for r in rows
            ]

    def purge_older_than(self, market: str, retention_days: int) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(days=retention_days)
        with self._sf() as db:
            res = db.execute(
                delete(TranscriptTurnORM).where(
                    TranscriptTurnORM.market == market,
                    TranscriptTurnORM.created_at < cutoff,
                )
            )
            db.commit()
            return res.rowcount or 0


class SessionRepo:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def save_state(
        self,
        interaction_id: str,
        market: str,
        language: str,
        state_dict: dict[str, Any],
        simulated_caller_phone: str | None = None,
        simulated_datetime: str | None = None,
        status: str = "ACTIVE",
    ) -> None:
        with self._sf() as db:
            existing = db.get(SessionORM, interaction_id)
            if existing:
                existing.state_json = json.dumps(state_dict, ensure_ascii=False)
                existing.status = status
                existing.updated_at = datetime.now(timezone.utc)
            else:
                db.add(
                    SessionORM(
                        interaction_id=interaction_id,
                        market=market,
                        language=language,
                        simulated_caller_phone=simulated_caller_phone,
                        simulated_datetime=simulated_datetime,
                        state_json=json.dumps(state_dict, ensure_ascii=False),
                        status=status,
                    )
                )
            db.commit()

    def load_state(self, interaction_id: str) -> dict[str, Any] | None:
        with self._sf() as db:
            row = db.get(SessionORM, interaction_id)
            if not row:
                return None
            return json.loads(row.state_json)


class OutboxRepo:
    def __init__(self, session_factory: sessionmaker[Session]) -> None:
        self._sf = session_factory

    def enqueue(
        self,
        idempotency_key: str,
        interaction_id: str,
        market: str,
        payload: dict[str, Any],
        last_error: str,
    ) -> None:
        with self._sf() as db:
            existing = db.scalar(
                select(OutboxORM).where(OutboxORM.idempotency_key == idempotency_key)
            )
            if existing:
                existing.attempts += 1
                existing.last_error = last_error
                existing.updated_at = datetime.now(timezone.utc)
            else:
                db.add(
                    OutboxORM(
                        idempotency_key=idempotency_key,
                        interaction_id=interaction_id,
                        market=market,
                        payload_json=json.dumps(payload, ensure_ascii=False),
                        status="PENDING_RECONCILIATION",
                        attempts=1,
                        last_error=last_error,
                    )
                )
            db.commit()

    def list_pending(self) -> list[dict[str, Any]]:
        with self._sf() as db:
            rows = db.scalars(
                select(OutboxORM)
                .where(OutboxORM.status == "PENDING_RECONCILIATION")
                .order_by(OutboxORM.created_at.asc())
            ).all()
            return [
                {
                    "id": r.id,
                    "idempotency_key": r.idempotency_key,
                    "interaction_id": r.interaction_id,
                    "market": r.market,
                    "payload": json.loads(r.payload_json),
                    "attempts": r.attempts,
                    "last_error": r.last_error,
                    "status": r.status,
                    "created_at": r.created_at.isoformat(),
                }
                for r in rows
            ]

    def list_all(self) -> list[dict[str, Any]]:
        with self._sf() as db:
            rows = db.scalars(select(OutboxORM).order_by(OutboxORM.created_at.desc())).all()
            return [
                {
                    "id": r.id,
                    "idempotency_key": r.idempotency_key,
                    "interaction_id": r.interaction_id,
                    "market": r.market,
                    "attempts": r.attempts,
                    "last_error": r.last_error,
                    "status": r.status,
                    "created_sr_id": r.created_sr_id,
                    "created_at": r.created_at.isoformat(),
                }
                for r in rows
            ]

    def mark_reconciled(self, outbox_id: int, sr_id: str) -> None:
        with self._sf() as db:
            row = db.get(OutboxORM, outbox_id)
            if row:
                row.status = "RECONCILED"
                row.created_sr_id = sr_id
                row.updated_at = datetime.now(timezone.utc)
                db.commit()

    def mark_retry_failed(self, outbox_id: int, error: str) -> None:
        with self._sf() as db:
            row = db.get(OutboxORM, outbox_id)
            if row:
                row.attempts += 1
                row.last_error = error
                row.updated_at = datetime.now(timezone.utc)
                db.commit()
