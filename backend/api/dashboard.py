"""Dashboard metrics computed from the local events & outbox tables (REQ-DSH-01, REQ-DSH-02)."""

from __future__ import annotations

import json
from collections import Counter
from typing import Any
from sqlalchemy import select
from sqlalchemy.orm import Session, sessionmaker

from backend.repositories.runtime_models import EventORM, OutboxORM


def compute_dashboard_metrics(session_factory: sessionmaker[Session]) -> dict[str, Any]:
    with session_factory() as db:
        events = db.scalars(select(EventORM)).all()
        pending_outbox = len(
            db.scalars(select(OutboxORM).where(OutboxORM.status == "PENDING_RECONCILIATION")).all()
        )

    vol_by_market: Counter[str] = Counter()
    id_outcomes: Counter[str] = Counter()
    intent_dist: Counter[str] = Counter()
    handover_reasons: Counter[str] = Counter()
    latencies: list[float] = []
    ratings: list[int] = []

    sr_created = 0
    sr_failed = 0
    unconfirmed_srs = 0
    dup_found = 0
    dup_none = 0
    after_hours_starts = 0
    total_starts = 0
    handovers_requested = 0

    for ev in events:
        payload = json.loads(ev.payload_json or "{}")
        etype = ev.event_type

        if etype == "conversation.started":
            vol_by_market[ev.market] += 1
            total_starts += 1
            if payload.get("in_service_hours") is False:
                after_hours_starts += 1
        elif etype == "identification.confirmed":
            id_outcomes["confirmed"] += 1
        elif etype == "identification.dummy_fallback":
            id_outcomes["dummy"] += 1
        elif etype == "identification.rejected":
            id_outcomes["rejected"] += 1
        elif etype == "intent.classified":
            intent_dist[payload.get("intent_id", "UNKNOWN")] += 1
        elif etype == "sr.created":
            sr_created += 1
        elif etype == "sr.create_failed":
            sr_failed += 1
        elif etype == "readback.max_reached":
            unconfirmed_srs += 1
        elif etype == "duplicate.found":
            dup_found += 1
        elif etype == "duplicate.none":
            dup_none += 1
        elif etype == "handover.requested":
            handovers_requested += 1
            handover_reasons[payload.get("reason", "OTHER")] += 1
        elif etype == "latency.turn":
            if "total_ms" in payload:
                latencies.append(float(payload["total_ms"]))
        elif etype == "customer.rating":
            if "rating" in payload:
                ratings.append(int(payload["rating"]))

    latencies.sort()
    p50 = latencies[len(latencies) // 2] if latencies else 0.0
    p95 = latencies[min(len(latencies) - 1, int(len(latencies) * 0.95))] if latencies else 0.0

    total_sr_attempts = sr_created + sr_failed
    sr_success_rate = round((sr_created / total_sr_attempts) * 100, 1) if total_sr_attempts else 100.0
    handover_rate = round((handovers_requested / total_starts) * 100, 1) if total_starts else 0.0
    automation_rate = round(100.0 - handover_rate, 1) if total_starts else 0.0

    return {
        "conversation_volume_by_market": dict(vol_by_market),
        "total_conversations": total_starts,
        "identification_outcomes": dict(id_outcomes),
        "intent_distribution": dict(intent_dist),
        "sr_creation_success_rate_pct": sr_success_rate,
        "outbox_backlog": pending_outbox,
        "handover_rate_pct": handover_rate,
        "handover_by_reason": dict(handover_reasons),
        "unconfirmed_sr_count": unconfirmed_srs,
        "duplicate_detection_rate_pct": (
            round((dup_found / (dup_found + dup_none)) * 100, 1) if (dup_found + dup_none) else 0.0
        ),
        "after_hours_share_pct": (
            round((after_hours_starts / total_starts) * 100, 1) if total_starts else 0.0
        ),
        "customer_acceptance_avg": round(sum(ratings) / len(ratings), 2) if ratings else None,
        "customer_acceptance_count": len(ratings),
        "turn_latency_p50_ms": round(p50, 1),
        "turn_latency_p95_ms": round(p95, 1),
        "voice_latency_target_note": "Voice target p95 <= 1500 ms will apply once audio (STT/TTS) is added.",
        # REQ-DSH-02: Business benefit metric, NOT an acceptance metric
        "business_benefit_automation_rate_pct": automation_rate,
    }
