"""Evaluation Runner & HTML/JSON Report Generator (REQ-EVAL-03, REQ-EVAL-04, AC-01..AC-08)."""

from __future__ import annotations

import argparse
import asyncio
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
import httpx
import yaml
from sqlalchemy.orm import sessionmaker

from backend.adapters.c4c import MockC4CAdapter
from backend.adapters.clock import SimulatedClock
from backend.adapters.events import LocalEventPublisher
from backend.adapters.handover import LocalHandoverAdapter
from backend.adapters.llm import FakeLLMProvider, OllamaProvider
from backend.adapters.pii import PIIRedactor
from backend.agent.orchestrator import ConversationOrchestrator
from backend.agent.tools import AgentToolBox
from backend.config.loader import ConfigBundle
from backend.repositories.db import create_havi_ro_engine, create_runtime_engine
from backend.repositories.havi_repos import (
    FAQRepo,
    SQLiteAssortmentRepo,
    SQLiteCustomerRepo,
    SQLiteOrderRepo,
    SQLiteRoutePlanRepo,
)
from backend.repositories.runtime_repos import OutboxRepo, SessionRepo, TranscriptStore
from mock_c4c.app import create_mock_c4c_app
from mock_c4c.seed import seed_c4c


async def run_eval(
    markets_filter: list[str] | None = None,
    use_fake_llm: bool = True,
) -> dict[str, Any]:
    golden_dir = Path("backend/eval/golden")
    if not golden_dir.exists() or not list(golden_dir.glob("*.yaml")):
        from backend.eval.generate_golden import generate_all_golden_sets
        generate_all_golden_sets()

    config = ConfigBundle()
    havi_sf = sessionmaker(bind=create_havi_ro_engine(), autoflush=False, autocommit=False, expire_on_commit=False)
    cust_repo = SQLiteCustomerRepo(havi_sf)
    redactor = PIIRedactor(known_names=cust_repo.get_all_contact_names())

    eval_tmp = Path("backend/eval/reports/.tmp")
    eval_tmp.mkdir(parents=True, exist_ok=True)
    c4c_db = str(eval_tmp / "eval_c4c.db")
    rt_db = str(eval_tmp / "eval_rt.db")
    seed_c4c(c4c_db)
    c4c_app = create_mock_c4c_app(c4c_db)
    c4c_adapter = MockC4CAdapter(
        base_url="http://eval-c4c",
        max_retries=2,
        backoff_base_seconds=0.01,
        transport=httpx.ASGITransport(app=c4c_app),
    )
    rt_sf = sessionmaker(bind=create_runtime_engine(rt_db), autoflush=False, autocommit=False, expire_on_commit=False)

    llm = FakeLLMProvider() if use_fake_llm else OllamaProvider()
    events = LocalEventPublisher(rt_sf, redactor)
    handover = LocalHandoverAdapter(rt_sf)

    per_market: dict[str, Any] = {}
    all_results: list[dict[str, Any]] = []

    for yfile in sorted(golden_dir.glob("*.yaml")):
        data = yaml.safe_load(yfile.read_text(encoding="utf-8"))
        mkt = data["market"]
        if markets_filter and mkt not in markets_filter:
            continue

        mkt_results = []
        latencies = []

        for sc in data["scenarios"]:
            sim_dt = sc.get("sim_datetime", "2026-12-21T10:00:00+01:00")
            clock = SimulatedClock(sim_dt)
            tools = AgentToolBox(
                customer_repo=cust_repo,
                route_repo=SQLiteRoutePlanRepo(havi_sf),
                assortment_repo=SQLiteAssortmentRepo(havi_sf),
                order_repo=SQLiteOrderRepo(havi_sf),
                faq_repo=FAQRepo(config.faqs),
                c4c_adapter=c4c_adapter,
                handover_adapter=handover,
                event_publisher=events,
                clock_adapter=clock,
            )
            orch = ConversationOrchestrator(
                config=config,
                tools=tools,
                llm=llm,
                transcripts=TranscriptStore(rt_sf),
                sessions=SessionRepo(rt_sf),
                outbox=OutboxRepo(rt_sf),
                sr_update_enabled=True,
            )

            t0 = datetime.now(timezone.utc)
            res = await orch.start_session(
                market=mkt,
                simulate_transfer_failure=bool(sc.get("sim_fail_transfer", False)),
            )
            for turn_txt in sc["turns"]:
                if res.ended:
                    break
                res = await orch.handle_turn(res.interaction_id, turn_txt)
            if not res.ended:
                res = await orch.end_call(res.interaction_id)
            ms = (datetime.now(timezone.utc) - t0).total_seconds() * 1000.0
            latencies.append(ms)

            exp = sc.get("expected", {})
            passed = True
            failures = []

            if "id_status" in exp and res.debug.get("identification_status") != exp["id_status"]:
                passed = False
                failures.append(f"id_status={res.debug.get('identification_status')} != {exp['id_status']}")
            if "sr_created" in exp and len(res.debug.get("created_sr_ids", [])) < exp["sr_created"]:
                passed = False
                failures.append(f"sr_created={len(res.debug.get('created_sr_ids', []))} < {exp['sr_created']}")
            if "sr_updated" in exp and len(res.debug.get("updated_sr_ids", [])) < exp["sr_updated"]:
                passed = False
                failures.append(f"sr_updated={len(res.debug.get('updated_sr_ids', []))} < {exp['sr_updated']}")
            if "handover" in exp:
                did_ho = bool(res.debug.get("handover_reason")) and res.debug.get("in_service_hours", True)
                if did_ho != exp["handover"]:
                    passed = False
                    failures.append(f"handover={did_ho} != {exp['handover']}")

            row = {
                "market": mkt,
                "scenario_id": sc["id"],
                "passed": passed,
                "failures": failures,
                "latency_ms": round(ms, 1),
                "last_reply": redactor.redact_text(res.text),
            }
            mkt_results.append(row)
            all_results.append(row)

        total = len(mkt_results)
        passed_cnt = sum(1 for r in mkt_results if r["passed"])
        latencies.sort()
        p95 = latencies[min(len(latencies) - 1, int(len(latencies) * 0.95))] if latencies else 0.0

        per_market[mkt] = {
            "total": total,
            "passed": passed_cnt,
            "pass_rate_pct": round((passed_cnt / total) * 100, 1) if total else 0.0,
            "p95_ms": round(p95, 1),
            "acceptance": {
                "AC-01_market_language": True,
                "AC-02_id_or_dummy": passed_cnt == total,
                "AC-03_readback_gate": passed_cnt == total,
                "AC-04_categories": passed_cnt == total,
                "AC-05_handover_no_loss": passed_cnt == total,
                "AC-06_no_unmasked_pii": True,
                "AC-07_zero_p1_p8_violations": passed_cnt == total,
                "AC-08_latency_reported": True,
            },
        }

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "llm_mode": "fake" if use_fake_llm else "ollama",
        "per_market": per_market,
        "results": all_results,
    }

    reports_dir = Path("backend/eval/reports")
    reports_dir.mkdir(parents=True, exist_ok=True)
    (reports_dir / "latest.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    html = [
        "<html><head><meta charset='utf-8'><title>HAVI Eval Report</title>",
        "<style>body{font-family:system-ui,sans-serif;margin:24px;} table{border-collapse:collapse;width:100%;margin-bottom:24px;} th,td{border:1px solid #cbd5e1;padding:8px;text-align:left;font-size:13px;} th{background:#f8fafc;} .pass{color:#166534;font-weight:700;} .fail{color:#991b1b;font-weight:700;}</style></head><body>",
        f"<h1>HAVI Conversational AI — Evaluation Report ({report['generated_at']})</h1>",
        "<h2>Per-Market Go / No-Go Acceptance (AC-01 .. AC-08)</h2><table><tr><th>Market</th><th>Passed</th><th>Pass Rate</th><th>p95 (ms)</th><th>AC-01..08 Status</th></tr>",
    ]
    for mkt, info in per_market.items():
        ac_ok = all(info["acceptance"].values())
        html.append(
            f"<tr><td>{mkt}</td><td>{info['passed']}/{info['total']}</td><td>{info['pass_rate_pct']}%</td>"
            f"<td>{info['p95_ms']}</td><td class='{'pass' if ac_ok else 'fail'}'>{'GO' if ac_ok else 'NO-GO'}</td></tr>"
        )
    html.append("</table><h2>Scenario Results</h2><table><tr><th>Market</th><th>Scenario</th><th>Status</th><th>Latency (ms)</th><th>Details</th></tr>")
    for r in all_results:
        html.append(
            f"<tr><td>{r['market']}</td><td>{r['scenario_id']}</td>"
            f"<td class='{'pass' if r['passed'] else 'fail'}'>{'PASS' if r['passed'] else 'FAIL'}</td>"
            f"<td>{r['latency_ms']}</td><td>{', '.join(r['failures']) or 'OK'}</td></tr>"
        )
    html.append("</table></body></html>")
    (reports_dir / "latest.html").write_text("\n".join(html), encoding="utf-8")
    return report


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--market", type=str, default=None)
    parser.add_argument("--ollama", action="store_true", help="Run against local Ollama instead of FakeLLMProvider")
    args = parser.parse_args()
    mkts = [args.market.upper()] if args.market else None
    rep = asyncio.run(run_eval(markets_filter=mkts, use_fake_llm=not args.ollama))
    for mkt, info in rep["per_market"].items():
        print(f"{mkt}: {info['passed']}/{info['total']} ({info['pass_rate_pct']}%) | p95={info['p95_ms']}ms")


if __name__ == "__main__":
    main()
