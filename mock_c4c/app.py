"""Separate Mock SAP C4C FastAPI Service + Minimal Web UI (REQ-ARCH-02, REQ-C4C-01..04)."""

from __future__ import annotations

import asyncio
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from backend.config.loader import get_settings
from mock_c4c.models import C4CBase, C4CCustomerORM, C4CQueueORM, ServiceRequestORM
from mock_c4c.schemas import FaultConfig, SRNote, ServiceRequestCreate, ServiceRequestOut, ServiceRequestUpdate


def _get_db_path() -> str:
    return os.environ.get("C4C_DB_PATH") or get_settings().c4c_db_path


def create_c4c_session_factory(db_path: str | None = None) -> sessionmaker[Session]:
    p = Path(db_path or _get_db_path()).resolve()
    p.parent.mkdir(parents=True, exist_ok=True)
    engine = create_engine(
        f"sqlite:///{p.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    C4CBase.metadata.create_all(engine)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def create_mock_c4c_app(db_path: str | None = None) -> FastAPI:
    app = FastAPI(title="HAVI Mock SAP C4C Service", version="1.0.0")
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    SessionLocal = create_c4c_session_factory(db_path)
    faults = FaultConfig()

    def get_db():
        db = SessionLocal()
        try:
            yield db
        finally:
            db.close()

    async def _apply_latency():
        if faults.latency_ms > 0:
            await asyncio.sleep(faults.latency_ms / 1000.0)

    def _to_out(sr: ServiceRequestORM) -> ServiceRequestOut:
        return ServiceRequestOut(
            id=sr.id,
            customer_id=sr.customer_id,
            is_dummy_customer=sr.is_dummy_customer,
            dummy_captured_details=json.loads(sr.dummy_captured_details_json or "{}"),
            service_category=sr.service_category,
            incident_category=sr.incident_category,
            cause_category=sr.cause_category,
            subject=sr.subject,
            summary=sr.summary,
            priority=sr.priority,
            status=sr.status,
            channel=sr.channel,
            origin=sr.origin,
            routing_queue=sr.routing_queue,
            owner_team=sr.owner_team,
            interaction_id=sr.interaction_id,
            related_sr_ids=json.loads(sr.related_sr_ids_json or "[]"),
            duplicate_of_sr_id=sr.duplicate_of_sr_id,
            handover_reason=sr.handover_reason,
            flag_unconfirmed=sr.flag_unconfirmed,
            flag_callback_required=sr.flag_callback_required,
            flag_unsupported_intent=sr.flag_unsupported_intent,
            lookups_performed=json.loads(sr.lookups_performed_json or "{}"),
            transcript_ref=sr.transcript_ref,
            notes=[SRNote(**n) for n in json.loads(sr.notes_json or "[]")],
            market=sr.market,
            language=sr.language,
            created_at=sr.created_at,
            updated_at=sr.updated_at,
        )

    @app.get("/health")
    async def health():
        return {"status": "ok", "service": "mock_c4c"}

    @app.get("/_admin/faults", response_model=FaultConfig)
    async def get_faults():
        return faults

    @app.post("/_admin/faults", response_model=FaultConfig)
    async def set_faults(cfg: FaultConfig):
        faults.create_fails = cfg.create_fails
        faults.update_fails = cfg.update_fails
        faults.query_fails = cfg.query_fails
        faults.latency_ms = cfg.latency_ms
        return faults

    @app.post("/sap/c4c/odata/v1/servicerequests", response_model=ServiceRequestOut, status_code=201)
    async def create_service_request(
        payload: ServiceRequestCreate,
        idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
        db: Session = Depends(get_db),
    ):
        await _apply_latency()
        if faults.create_fails:
            raise HTTPException(status_code=503, detail="Simulated C4C create failure")
        if not idempotency_key:
            raise HTTPException(status_code=400, detail="Idempotency-Key header is required")

        existing = db.scalar(
            select(ServiceRequestORM).where(ServiceRequestORM.idempotency_key == idempotency_key)
        )
        if existing:
            return _to_out(existing)

        # Generate C4C-style numeric ID
        all_ids = db.scalars(select(ServiceRequestORM.id)).all()
        numeric_ids = [int(x) for x in all_ids if x.isdigit()]
        next_id = str(max(numeric_ids, default=8000000) + 1)

        now = datetime.now(timezone.utc)
        sr = ServiceRequestORM(
            id=next_id,
            idempotency_key=idempotency_key,
            customer_id=payload.customer_id,
            is_dummy_customer=payload.is_dummy_customer,
            dummy_captured_details_json=json.dumps(payload.dummy_captured_details, ensure_ascii=False),
            service_category=payload.service_category,
            incident_category=payload.incident_category,
            cause_category=payload.cause_category,
            subject=payload.subject,
            summary=payload.summary,
            priority=payload.priority,
            status=payload.status,
            channel=payload.channel,
            origin=payload.origin,
            routing_queue=payload.routing_queue,
            owner_team=payload.owner_team,
            interaction_id=payload.interaction_id,
            related_sr_ids_json=json.dumps(payload.related_sr_ids),
            duplicate_of_sr_id=payload.duplicate_of_sr_id,
            handover_reason=payload.handover_reason,
            flag_unconfirmed=payload.flag_unconfirmed,
            flag_callback_required=payload.flag_callback_required,
            flag_unsupported_intent=payload.flag_unsupported_intent,
            lookups_performed_json=json.dumps(payload.lookups_performed, ensure_ascii=False),
            transcript_ref=payload.transcript_ref or payload.interaction_id,
            notes_json=json.dumps([n.model_dump() for n in payload.notes], ensure_ascii=False),
            market=payload.market,
            language=payload.language,
            created_at=now,
            updated_at=now,
        )
        db.add(sr)
        db.commit()
        db.refresh(sr)
        return _to_out(sr)

    @app.get("/sap/c4c/odata/v1/servicerequests", response_model=list[ServiceRequestOut])
    async def query_service_requests(
        customer: str | None = Query(default=None),
        status: str | None = Query(default=None),
        serviceCategory: str | None = Query(default=None),
        incidentCategory: str | None = Query(default=None),
        createdAfter: str | None = Query(default=None),
        market: str | None = Query(default=None),
        db: Session = Depends(get_db),
    ):
        await _apply_latency()
        if faults.query_fails:
            raise HTTPException(status_code=503, detail="Simulated C4C query failure")

        stmt = select(ServiceRequestORM).order_by(ServiceRequestORM.created_at.desc())
        if customer:
            stmt = stmt.where(ServiceRequestORM.customer_id == customer)
        if status:
            stmt = stmt.where(ServiceRequestORM.status == status)
        if serviceCategory:
            stmt = stmt.where(ServiceRequestORM.service_category == serviceCategory)
        if incidentCategory:
            stmt = stmt.where(ServiceRequestORM.incident_category == incidentCategory)
        if market:
            stmt = stmt.where(ServiceRequestORM.market == market)
        if createdAfter:
            dt = datetime.fromisoformat(createdAfter.replace("Z", "+00:00"))
            stmt = stmt.where(ServiceRequestORM.created_at >= dt)

        rows = db.scalars(stmt).all()
        return [_to_out(r) for r in rows]

    @app.get("/sap/c4c/odata/v1/servicerequests/{sr_id}", response_model=ServiceRequestOut)
    async def get_service_request(sr_id: str, db: Session = Depends(get_db)):
        await _apply_latency()
        if faults.query_fails:
            raise HTTPException(status_code=503, detail="Simulated C4C query failure")
        sr = db.get(ServiceRequestORM, sr_id)
        if not sr:
            raise HTTPException(status_code=404, detail="Service Request not found")
        return _to_out(sr)

    @app.patch("/sap/c4c/odata/v1/servicerequests/{sr_id}", response_model=ServiceRequestOut)
    async def update_service_request(
        sr_id: str,
        patch: ServiceRequestUpdate,
        db: Session = Depends(get_db),
    ):
        await _apply_latency()
        if faults.update_fails:
            raise HTTPException(status_code=503, detail="Simulated C4C update failure")
        sr = db.get(ServiceRequestORM, sr_id)
        if not sr:
            raise HTTPException(status_code=404, detail="Service Request not found")

        if patch.append_note:
            notes = json.loads(sr.notes_json or "[]")
            notes.append(patch.append_note.model_dump())
            sr.notes_json = json.dumps(notes, ensure_ascii=False)
        if patch.add_related_sr_id:
            rel = json.loads(sr.related_sr_ids_json or "[]")
            if patch.add_related_sr_id not in rel:
                rel.append(patch.add_related_sr_id)
            sr.related_sr_ids_json = json.dumps(rel)
        if patch.priority is not None:
            sr.priority = patch.priority
        if patch.status is not None:
            sr.status = patch.status
        if patch.flag_unconfirmed is not None:
            sr.flag_unconfirmed = patch.flag_unconfirmed
        if patch.flag_callback_required is not None:
            sr.flag_callback_required = patch.flag_callback_required
        if patch.flag_unsupported_intent is not None:
            sr.flag_unsupported_intent = patch.flag_unsupported_intent
        if patch.customer_id is not None:
            sr.customer_id = patch.customer_id
        if patch.is_dummy_customer is not None:
            sr.is_dummy_customer = patch.is_dummy_customer

        sr.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(sr)
        return _to_out(sr)

    @app.get("/sap/c4c/odata/v1/customers/{cust_id}")
    async def get_c4c_customer(cust_id: str, db: Session = Depends(get_db)):
        cust = db.get(C4CCustomerORM, cust_id)
        if not cust:
            raise HTTPException(status_code=404, detail="Customer not found in C4C")
        return {"id": cust.id, "market": cust.market, "name": cust.name, "is_dummy": cust.is_dummy}

    @app.get("/queues")
    async def list_queues(market: str | None = None, db: Session = Depends(get_db)):
        stmt = select(C4CQueueORM)
        if market:
            stmt = stmt.where(C4CQueueORM.market == market)
        rows = db.scalars(stmt).all()
        return [
            {"queue_id": q.queue_id, "market": q.market, "queue_type": q.queue_type, "team_name": q.team_name}
            for q in rows
        ]

    @app.get("/", response_class=HTMLResponse)
    @app.get("/ui", response_class=HTMLResponse)
    async def c4c_ui():
        """REQ-C4C-04: Minimal Mock SAP C4C Web UI for CS agents."""
        return """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Mock SAP C4C — Service Requests</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 0; background: #f4f6f9; color: #1f2937; }
  header { background: #0a6ed1; color: #fff; padding: 12px 24px; display: flex; justify-content: space-between; align-items: center; }
  .container { padding: 20px 24px; max-width: 1300px; margin: 0 auto; }
  .toolbar { display: flex; gap: 12px; margin-bottom: 16px; align-items: center; }
  select, input, button { padding: 6px 10px; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 14px; }
  button { background: #0a6ed1; color: #fff; border: none; cursor: pointer; }
  button.secondary { background: #475569; }
  table { width: 100%; border-collapse: collapse; background: #fff; border-radius: 8px; overflow: hidden; box-shadow: 0 1px 3px rgba(0,0,0,0.08); }
  th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
  th { background: #f8fafc; font-weight: 600; }
  .badge { padding: 2px 8px; border-radius: 12px; font-size: 11px; font-weight: 600; display: inline-block; }
  .OPEN { background: #dbeafe; color: #1e40af; }
  .IN_PROGRESS { background: #fef3c7; color: #92400e; }
  .CLOSED { background: #dcfce7; color: #166534; }
  .URGENT { background: #fee2e2; color: #991b1b; }
  .modal { background: #fff; padding: 16px; border-radius: 8px; margin-top: 16px; box-shadow: 0 2px 6px rgba(0,0,0,0.1); }
</style>
</head>
<body>
<header>
  <div><strong>SAP C4C (Mock)</strong> — Customer Service Queue</div>
  <div style="font-size:13px;">System of Record Simulation</div>
</header>
<div class="container">
  <div class="toolbar">
    <label>Market:
      <select id="mkt" onchange="loadSRs()">
        <option value="">All</option>
        <option value="DE">DE</option><option value="IT">IT</option>
        <option value="PL">PL</option><option value="NL">NL</option>
        <option value="ES">ES</option><option value="SE">SE</option><option value="UK">UK</option>
      </select>
    </label>
    <label>Status:
      <select id="st" onchange="loadSRs()">
        <option value="">All</option>
        <option value="OPEN">OPEN</option>
        <option value="IN_PROGRESS">IN_PROGRESS</option>
        <option value="CLOSED">CLOSED</option>
      </select>
    </label>
    <button onclick="loadSRs()">Refresh</button>
  </div>
  <table>
    <thead>
      <tr>
        <th>SR ID</th><th>Market</th><th>Customer</th><th>Subject</th>
        <th>Categories</th><th>Priority</th><th>Status</th><th>Flags</th><th>Actions</th>
      </tr>
    </thead>
    <tbody id="rows"></tbody>
  </table>
  <div id="detail" class="modal" style="display:none;"></div>
</div>
<script>
async function loadSRs() {
  const mkt = document.getElementById('mkt').value;
  const st = document.getElementById('st').value;
  const params = new URLSearchParams();
  if (mkt) params.set('market', mkt);
  if (st) params.set('status', st);
  const res = await fetch('/sap/c4c/odata/v1/servicerequests?' + params.toString());
  const data = await res.json();
  const tbody = document.getElementById('rows');
  tbody.innerHTML = data.map(sr => `
    <tr>
      <td><a href="#" onclick="showDetail('${sr.id}');return false;"><strong>${sr.id}</strong></a></td>
      <td>${sr.market}</td>
      <td>${sr.customer_id} ${sr.is_dummy_customer ? '<span class="badge URGENT">DUMMY</span>' : ''}</td>
      <td>${sr.subject}</td>
      <td>${sr.service_category} / ${sr.incident_category}</td>
      <td><span class="badge ${sr.priority}">${sr.priority}</span></td>
      <td><span class="badge ${sr.status}">${sr.status}</span></td>
      <td>
        ${sr.flag_unconfirmed ? '<span class="badge URGENT">UNCONFIRMED</span>' : ''}
        ${sr.flag_callback_required ? '<span class="badge URGENT">CALLBACK</span>' : ''}
        ${sr.flag_unsupported_intent ? '<span class="badge IN_PROGRESS">UNSUPPORTED</span>' : ''}
      </td>
      <td>
        <button onclick="setStatus('${sr.id}','IN_PROGRESS')">In Progress</button>
        <button class="secondary" onclick="setStatus('${sr.id}','CLOSED')">Close</button>
      </td>
    </tr>
  `).join('');
}
async function setStatus(id, status) {
  await fetch('/sap/c4c/odata/v1/servicerequests/' + id, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({status})
  });
  loadSRs();
}
async function showDetail(id) {
  const res = await fetch('/sap/c4c/odata/v1/servicerequests/' + id);
  const sr = await res.json();
  const d = document.getElementById('detail');
  d.style.display = 'block';
  d.innerHTML = `
    <h3>SR #${sr.id} — ${sr.subject}</h3>
    <p><strong>Summary:</strong> ${sr.summary}</p>
    <p><strong>Customer:</strong> ${sr.customer_id} (Dummy: ${sr.is_dummy_customer})</p>
    <p><strong>Transcript Ref:</strong> <code>${sr.transcript_ref}</code> (Interaction: <code>${sr.interaction_id}</code>)</p>
    <p><strong>Lookups:</strong> <code>${JSON.stringify(sr.lookups_performed)}</code></p>
    <p><strong>Notes:</strong></p>
    <ul>${sr.notes.map(n => `<li>${n.timestamp} [${n.author}]: ${n.text}</li>`).join('')}</ul>
    ${sr.is_dummy_customer ? `
      <div style="margin-top:12px;">
        <input id="realCust" placeholder="Real SAP Customer ID (e.g. DE100001)" />
        <button onclick="reassignCustomer('${sr.id}')">Reassign from Dummy</button>
      </div>` : ''}
  `;
}
async function reassignCustomer(id) {
  const cid = document.getElementById('realCust').value.trim();
  if (!cid) return;
  await fetch('/sap/c4c/odata/v1/servicerequests/' + id, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({customer_id: cid, is_dummy_customer: false})
  });
  showDetail(id);
  loadSRs();
}
loadSRs();
</script>
</body>
</html>"""

    return app


app = create_mock_c4c_app()
