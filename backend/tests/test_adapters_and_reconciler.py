"""Tests for ChannelAdapter, JSON logging, HandoverAdapter, OutboxReconciler, and Purge CLI."""

from __future__ import annotations

import json
import pytest

from backend.adapters.channel import ChannelTurnOutput, TextChannelAdapter, VoiceChannelAdapter
from backend.adapters.handover import LocalHandoverAdapter
from backend.adapters.logging_setup import configure_logging
from backend.adapters.pii import PIIRedactor
from backend.agent.purge_cli import run_retention_purge
from backend.agent.reconciler import OutboxReconciler
from backend.tests.test_state_machine import _build_env


def test_channel_adapters():
    text_ch = TextChannelAdapter()
    tin = text_ch.receive_user_turn({"interaction_id": "i1", "text": "  Hallo  "})
    assert tin.text == "Hallo"
    tout = text_ch.send_agent_turn(
        ChannelTurnOutput(interaction_id="i1", text="Hi", state="IDENTIFY", ended=False, metadata={})
    )
    assert tout["text"] == "Hi"

    voice_ch = VoiceChannelAdapter()
    with pytest.raises(NotImplementedError):
        voice_ch.receive_user_turn(b"audio")
    with pytest.raises(NotImplementedError):
        voice_ch.send_agent_turn(
            ChannelTurnOutput(interaction_id="i1", text="Hi", state="IDENTIFY", ended=False, metadata={})
        )


def test_json_logging_masks_pii(tmp_path, monkeypatch):
    monkeypatch.setenv("LOG_DIR", str(tmp_path))
    from backend.config.loader import get_settings
    get_settings.cache_clear()

    redactor = PIIRedactor(known_names={"Max Mustermann"})
    logger = configure_logging(redactor)
    logger.info(
        "Caller Max Mustermann called from +49 170 1112233",
        extra={"interaction_id": "int-99", "extra_data": {"email": "max@bistro.de"}},
    )
    for h in logger.handlers:
        h.flush()
        h.close()
    log_text = (tmp_path / "agent.jsonl").read_text(encoding="utf-8")
    assert "Max Mustermann" not in log_text
    assert "+49 170 1112233" not in log_text
    assert "max@bistro.de" not in log_text
    assert "[PERSON]" in log_text
    assert "[EMAIL]" in log_text
    get_settings.cache_clear()


async def test_outbox_reconciliation_on_c4c_outage(tmp_path):
    orch, tools, c4c_app, _ = _build_env(tmp_path)
    cust = tools.customer_lookup(sap_customer_number="DE100005")[0]

    # Enable C4C create_fails fault
    import httpx
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=c4c_app), base_url="http://t") as c:
        await c.post("/_admin/faults", json={"create_fails": True, "update_fails": False, "query_fails": False, "latency_ms": 0})

    s = await orch.start_session(market="DE", simulated_caller_phone=cust["phone"])
    await orch.handle_turn(s.interaction_id, "Ja")
    await orch.handle_turn(s.interaction_id, "Ich möchte mit einem Mitarbeiter sprechen")

    pending = orch.outbox.list_pending()
    assert len(pending) == 1

    # Disable fault and reconcile
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=c4c_app), base_url="http://t") as c:
        await c.post("/_admin/faults", json={"create_fails": False, "update_fails": False, "query_fails": False, "latency_ms": 0})

    reconciler = OutboxReconciler(orch.outbox, tools._c4c, tools._events)
    res = await reconciler.reconcile_once()
    assert res["reconciled"] == 1
    assert len(orch.outbox.list_pending()) == 0


def test_retention_purge_runs():
    res = run_retention_purge()
    assert set(res.keys()) == {"DE", "IT", "PL", "NL", "ES", "SE", "UK"}
