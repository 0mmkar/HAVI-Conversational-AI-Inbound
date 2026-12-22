"""Outbox Reconciler for C4C write failures (REQ-SR-06)."""

from __future__ import annotations

import logging
from typing import Any

from backend.adapters.c4c import C4CAdapter, C4CError
from backend.adapters.events import EventPublisher
from backend.repositories.runtime_repos import OutboxRepo

logger = logging.getLogger("havi_agent")


class OutboxReconciler:
    def __init__(
        self,
        outbox: OutboxRepo,
        c4c: C4CAdapter,
        events: EventPublisher,
    ) -> None:
        self.outbox = outbox
        self.c4c = c4c
        self.events = events

    async def reconcile_once(self) -> dict[str, Any]:
        pending = self.outbox.list_pending()
        reconciled = 0
        failed = 0
        for item in pending:
            try:
                sr = await self.c4c.create_sr(
                    payload=item["payload"],
                    idempotency_key=item["idempotency_key"],
                )
                self.outbox.mark_reconciled(item["id"], sr["id"])
                self.events.publish(
                    event_type="sr.reconciled",
                    interaction_id=item["interaction_id"],
                    market=item["market"],
                    state="RECONCILIATION",
                    payload={"sr_id": sr["id"], "idempotency_key": item["idempotency_key"]},
                )
                reconciled += 1
            except C4CError as exc:
                self.outbox.mark_retry_failed(item["id"], str(exc))
                failed += 1
                logger.warning(
                    "Outbox reconciliation retry failed",
                    extra={"interaction_id": item["interaction_id"], "extra_data": {"error": str(exc)}},
                )
        return {"pending_checked": len(pending), "reconciled": reconciled, "failed": failed}
