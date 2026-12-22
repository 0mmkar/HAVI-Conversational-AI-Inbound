"""Seed script for Mock SAP C4C database (c4c_mock.db, REQ-DATA-06)."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from backend.config.loader import get_config_bundle, get_settings
from mock_c4c.models import C4CBase, C4CCustomerORM, C4CQueueORM, ServiceRequestORM

QUEUE_DEFS = [
    ("CUSTOMER_SERVICE", "Customer Service"),
    ("CLAIMS_QUALITY", "Claims / Quality"),
    ("MASTER_DATA", "Master Data"),
    ("FINANCE", "Finance"),
    ("TRANSPORT_DISPATCH", "Transport / Dispatch"),
]


def seed_c4c(db_path: str | None = None) -> dict[str, int]:
    bundle = get_config_bundle()
    settings = get_settings()
    p = Path(db_path or settings.c4c_db_path).resolve()
    p.parent.mkdir(parents=True, exist_ok=True)
    if p.exists():
        p.unlink()

    engine = create_engine(f"sqlite:///{p.as_posix()}", future=True)
    C4CBase.metadata.drop_all(engine)
    C4CBase.metadata.create_all(engine)

    now = datetime.now(timezone.utc)
    sr_counter = 8000001
    counts = {"dummy_customers": 0, "queues": 0, "srs": 0}

    with Session(engine) as session:
        for mkt_code, mkt_cfg in bundle.markets.items():
            # Dummy customer per market
            session.add(
                C4CCustomerORM(
                    id=mkt_cfg.dummy_customer_id,
                    market=mkt_code,
                    name=f"DUMMY CUSTOMER ({mkt_code})",
                    is_dummy=True,
                )
            )
            counts["dummy_customers"] += 1

            # Queues per market
            for q_type, q_name in QUEUE_DEFS:
                session.add(
                    C4CQueueORM(
                        queue_id=f"{mkt_code}_{q_type}",
                        market=mkt_code,
                        queue_type=q_type,
                        team_name=f"{q_name} ({mkt_code})",
                    )
                )
                counts["queues"] += 1

            # Pre-existing open & closed SRs for duplicate-check demos
            # Customer <MKT>100001 gets an OPEN ORDER_CHANGE SR created 1 day ago
            # Customer <MKT>100002 gets an OPEN MISSING_ITEM SR created 1 day ago
            # Customer <MKT>100003 gets a CLOSED SR created 5 days ago
            samples = [
                (
                    f"{mkt_code}100001",
                    "CS_ORDER_MGMT",
                    "INC_ORDER_CHANGE",
                    "CAUSE_CUSTOMER_REQ",
                    "OPEN",
                    1,
                    "Existing open order change request",
                ),
                (
                    f"{mkt_code}100002",
                    "CS_CLAIMS",
                    "INC_MISSING_ITEM",
                    "CAUSE_SHORT_PICK",
                    "OPEN",
                    1,
                    "Existing open missing item claim",
                ),
                (
                    f"{mkt_code}100003",
                    "CS_DELIVERY",
                    "INC_LATE_DELIVERY",
                    "CAUSE_TRANSPORT_DELAY",
                    "CLOSED",
                    5,
                    "Resolved late delivery enquiry",
                ),
            ]
            for cust_id, s_cat, i_cat, c_cat, status, days_ago, subj in samples:
                sr_id = str(sr_counter)
                sr_counter += 1
                created = now - timedelta(days=days_ago)
                session.add(
                    ServiceRequestORM(
                        id=sr_id,
                        idempotency_key=f"seed-{sr_id}",
                        customer_id=cust_id,
                        is_dummy_customer=False,
                        dummy_captured_details_json="{}",
                        service_category=s_cat,
                        incident_category=i_cat,
                        cause_category=c_cat,
                        subject=f"[{mkt_code}] {subj}",
                        summary=f"Seeded {status} SR for {cust_id}: {subj}",
                        priority="NORMAL",
                        status=status,
                        channel="PHONE",
                        origin="HUMAN_AGENT",
                        routing_queue="CUSTOMER_SERVICE",
                        owner_team=f"Customer Service ({mkt_code})",
                        interaction_id=f"seed-interaction-{sr_id}",
                        related_sr_ids_json="[]",
                        lookups_performed_json="{}",
                        transcript_ref=f"seed-interaction-{sr_id}",
                        notes_json=json.dumps([
                            {"timestamp": created.isoformat(), "author": "SEED", "text": subj}
                        ]),
                        market=mkt_code,
                        language=mkt_cfg.language,
                        created_at=created,
                        updated_at=created,
                    )
                )
                counts["srs"] += 1

        session.commit()
    return counts


if __name__ == "__main__":
    res = seed_c4c()
    print(f"Seeded Mock C4C: {res}")
