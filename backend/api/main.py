"""FastAPI Backend for HAVI Conversational AI Agent (Chat Simulator + Back-office + RBAC)."""

from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from typing import Any
import httpx
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from sqlalchemy import select

from backend.adapters.c4c import MockC4CAdapter, ODataC4CAdapter
from backend.adapters.channel import ChannelTurnOutput, TextChannelAdapter
from backend.adapters.clock import SimulatedClock, SystemClock
from backend.adapters.events import LocalEventPublisher
from backend.adapters.handover import LocalHandoverAdapter
from backend.adapters.llm import FakeLLMProvider, GCPVertexAIProvider, LLMProvider, OllamaProvider
from backend.adapters.logging_setup import configure_logging
from backend.adapters.pii import PIIRedactor
from backend.agent.orchestrator import ConversationOrchestrator
from backend.agent.purge_cli import run_retention_purge
from backend.agent.reconciler import OutboxReconciler
from backend.agent.tools import AgentToolBox
from backend.api.auth import DemoUser, authenticate_user, require_roles
from backend.api.dashboard import compute_dashboard_metrics
from backend.config.loader import get_config_bundle, get_settings
from backend.repositories.db import get_havi_ro_session_factory, get_runtime_session_factory
from backend.repositories.havi_models import CustomerORM
from backend.repositories.havi_repos import (
    FAQRepo,
    SQLiteAssortmentRepo,
    SQLiteCustomerRepo,
    SQLiteOrderRepo,
    SQLiteRoutePlanRepo,
)
from backend.repositories.runtime_models import EventORM, HandoverQueueORM, SessionORM
from backend.repositories.runtime_repos import OutboxRepo, SessionRepo, TranscriptStore


class LoginRequest(BaseModel):
    username: str
    password: str


class StartSessionRequest(BaseModel):
    market: str = "DE"
    simulated_caller_phone: str | None = None
    simulated_datetime: str | None = None
    simulate_transfer_failure: bool = False
    transfer_failure_probability: float = 0.0
    use_fake_llm: bool = False


class ChatTurnRequest(BaseModel):
    interaction_id: str
    text: str
    use_fake_llm: bool = False


class EndCallRequest(BaseModel):
    interaction_id: str


class RatingRequest(BaseModel):
    interaction_id: str
    market: str
    rating: int = Field(..., ge=1, le=5)


class FaultToggleRequest(BaseModel):
    create_fails: bool = False
    update_fails: bool = False
    query_fails: bool = False
    latency_ms: int = 0


def _build_llm(use_fake: bool = False) -> LLMProvider:
    settings = get_settings()
    if use_fake or settings.llm_provider == "fake":
        return FakeLLMProvider()
    if settings.llm_provider == "gcp_vertex":
        return GCPVertexAIProvider()
    return OllamaProvider()


def create_app() -> FastAPI:
    config = get_config_bundle()
    settings = get_settings()
    havi_sf = get_havi_ro_session_factory()
    rt_sf = get_runtime_session_factory()

    cust_repo = SQLiteCustomerRepo(havi_sf)
    redactor = PIIRedactor(known_names=cust_repo.get_all_contact_names())
    configure_logging(redactor)

    events = LocalEventPublisher(rt_sf, redactor)
    c4c = ODataC4CAdapter() if settings.c4c_mode == "odata" else MockC4CAdapter()
    handover = LocalHandoverAdapter(rt_sf)
    transcripts = TranscriptStore(rt_sf)
    sessions = SessionRepo(rt_sf)
    outbox = OutboxRepo(rt_sf)
    reconciler = OutboxReconciler(outbox, c4c, events)
    channel = TextChannelAdapter()

    async def _periodic_background():
        while True:
            await asyncio.sleep(30)
            try:
                await reconciler.reconcile_once()
            except Exception:
                pass

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        task = asyncio.create_task(_periodic_background())
        try:
            yield
        finally:
            task.cancel()

    app = FastAPI(title="HAVI Conversational AI Agent API", version="1.0.0", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_methods=["*"],
        allow_headers=["*"],
    )

    def _make_orchestrator(simulated_datetime: str | None = None, use_fake_llm: bool = False) -> ConversationOrchestrator:
        clock = SimulatedClock(simulated_datetime) if simulated_datetime else SystemClock()
        tools = AgentToolBox(
            customer_repo=cust_repo,
            route_repo=SQLiteRoutePlanRepo(havi_sf),
            assortment_repo=SQLiteAssortmentRepo(havi_sf),
            order_repo=SQLiteOrderRepo(havi_sf),
            faq_repo=FAQRepo(config.faqs),
            c4c_adapter=c4c,
            handover_adapter=handover,
            event_publisher=events,
            clock_adapter=clock,
        )
        return ConversationOrchestrator(
            config=config,
            tools=tools,
            llm=_build_llm(use_fake_llm),
            transcripts=transcripts,
            sessions=sessions,
            outbox=outbox,
            sr_update_enabled=settings.features_sr_update_enabled,
        )

    @app.get("/health")
    async def health():
        return {"status": "ok", "markets": list(config.markets.keys())}

    # --- Auth ---
    @app.post("/api/auth/login")
    async def login(req: LoginRequest):
        token, user = authenticate_user(req.username, req.password)
        return {"token": token, "user": user.model_dump()}

    # --- Simulator Helpers ---
    @app.get("/api/simulator/phones")
    async def list_simulator_phones(market: str = Query(default="DE")):
        """Return labelled seeded phone numbers for each edge case (REQ-SES-01)."""
        with havi_sf() as db:
            rows = db.scalars(
                select(CustomerORM).where(CustomerORM.market == market.upper()).limit(30)
            ).all()
        picked: dict[str, dict[str, str]] = {}
        for r in rows:
            tag = r.edge_case_tag or "single_match"
            if tag not in picked:
                picked[tag] = {
                    "label": f"{tag}: {r.phone} ({r.sap_customer_number} - {r.city})",
                    "phone": r.phone,
                    "customer_number": r.sap_customer_number,
                    "edge_case": tag,
                }
        out = list(picked.values())
        out.append({"label": "unknown: +49 999 0000000 (not in DB)", "phone": "+49 999 0000000", "customer_number": "", "edge_case": "unknown"})
        return out

    # --- Chat Simulator ---
    @app.post("/api/chat/start")
    async def chat_start(req: StartSessionRequest):
        orch = _make_orchestrator(req.simulated_datetime, req.use_fake_llm)
        res = await orch.start_session(
            market=req.market,
            simulated_caller_phone=req.simulated_caller_phone,
            simulated_datetime=req.simulated_datetime,
            simulate_transfer_failure=req.simulate_transfer_failure,
            transfer_failure_probability=req.transfer_failure_probability,
        )
        return channel.send_agent_turn(
            ChannelTurnOutput(
                interaction_id=res.interaction_id,
                text=res.text,
                state=res.state,
                ended=res.ended,
                metadata=res.debug,
            )
        )

    @app.post("/api/chat/turn")
    async def chat_turn(req: ChatTurnRequest):
        saved = sessions.load_state(req.interaction_id)
        if not saved:
            raise HTTPException(status_code=404, detail="Session not found")
        turn_in = channel.receive_user_turn({"interaction_id": req.interaction_id, "text": req.text})
        orch = _make_orchestrator(saved.get("simulated_datetime"), req.use_fake_llm)
        try:
            res = await orch.handle_turn(turn_in.interaction_id, turn_in.text)
        except Exception as exc:
            raise HTTPException(status_code=503, detail=f"LLM/Backend error: {exc}") from exc
        return channel.send_agent_turn(
            ChannelTurnOutput(
                interaction_id=res.interaction_id,
                text=res.text,
                state=res.state,
                ended=res.ended,
                metadata=res.debug,
            )
        )

    @app.post("/api/chat/end")
    async def chat_end(req: EndCallRequest):
        saved = sessions.load_state(req.interaction_id)
        if not saved:
            raise HTTPException(status_code=404, detail="Session not found")
        orch = _make_orchestrator(saved.get("simulated_datetime"))
        res = await orch.end_call(req.interaction_id)
        return channel.send_agent_turn(
            ChannelTurnOutput(
                interaction_id=res.interaction_id,
                text=res.text,
                state=res.state,
                ended=res.ended,
                metadata=res.debug,
            )
        )

    @app.post("/api/chat/rate")
    async def chat_rate(req: RatingRequest):
        events.publish(
            event_type="customer.rating",
            interaction_id=req.interaction_id,
            market=req.market,
            state="END",
            payload={"rating": req.rating},
        )
        return {"ok": True}

    @app.get("/api/chat/events/{interaction_id}")
    async def chat_events(interaction_id: str):
        with rt_sf() as db:
            rows = db.scalars(
                select(EventORM)
                .where(EventORM.interaction_id == interaction_id)
                .order_by(EventORM.timestamp.asc())
            ).all()
            return [
                {
                    "event_id": r.event_id,
                    "event_type": r.event_type,
                    "state": r.state,
                    "timestamp": r.timestamp.isoformat(),
                    "payload": json.loads(r.payload_json or "{}"),
                }
                for r in rows
            ]

    # --- Back-office (RBAC protected, REQ-SEC-01) ---
    @app.get("/api/backoffice/queue")
    async def bo_queue(user: DemoUser = Depends(require_roles("cs_agent", "admin"))):
        with rt_sf() as db:
            stmt = select(HandoverQueueORM).order_by(HandoverQueueORM.created_at.desc())
            if user.role == "cs_agent" and user.market:
                stmt = stmt.where(HandoverQueueORM.market == user.market)
            rows = db.scalars(stmt).all()
            return [
                {
                    "id": r.id,
                    "interaction_id": r.interaction_id,
                    "market": r.market,
                    "queue_id": r.queue_id,
                    "team_name": r.team_name,
                    "sr_ids": json.loads(r.sr_ids_json or "[]"),
                    "customer_id": r.customer_id,
                    "is_dummy_customer": r.is_dummy_customer,
                    "intent": r.intent,
                    "priority": r.priority,
                    "handover_reason": r.handover_reason,
                    "summary": r.summary,
                    "transcript_ref": r.transcript_ref,
                    "status": r.status,
                    "created_at": r.created_at.isoformat(),
                }
                for r in rows
            ]

    @app.get("/api/backoffice/transcripts")
    async def bo_list_sessions(
        market: str | None = None,
        interaction_id: str | None = None,
        user: DemoUser = Depends(require_roles("cs_agent", "admin")),
    ):
        with rt_sf() as db:
            stmt = select(SessionORM).order_by(SessionORM.created_at.desc()).limit(50)
            if user.role == "cs_agent" and user.market:
                stmt = stmt.where(SessionORM.market == user.market)
            elif market:
                stmt = stmt.where(SessionORM.market == market.upper())
            if interaction_id:
                stmt = stmt.where(SessionORM.interaction_id == interaction_id)
            rows = db.scalars(stmt).all()
            return [
                {
                    "interaction_id": r.interaction_id,
                    "market": r.market,
                    "language": r.language,
                    "status": r.status,
                    "created_at": r.created_at.isoformat(),
                }
                for r in rows
            ]

    @app.get("/api/backoffice/transcripts/{interaction_id}")
    async def bo_get_transcript(
        interaction_id: str,
        user: DemoUser = Depends(require_roles("cs_agent", "admin")),
    ):
        saved = sessions.load_state(interaction_id)
        if not saved:
            raise HTTPException(status_code=404, detail="Transcript not found")
        if user.role == "cs_agent" and user.market and saved.get("market") != user.market:
            raise HTTPException(status_code=403, detail="Cross-market transcript access denied")
        return {
            "interaction_id": interaction_id,
            "market": saved.get("market"),
            "turns": transcripts.get_transcript(interaction_id),
        }

    @app.get("/api/backoffice/dashboard")
    async def bo_dashboard(user: DemoUser = Depends(require_roles("cs_agent", "analyst", "admin"))):
        return compute_dashboard_metrics(rt_sf)

    @app.get("/api/backoffice/outbox")
    async def bo_outbox(user: DemoUser = Depends(require_roles("admin"))):
        return outbox.list_all()

    @app.post("/api/backoffice/outbox/reconcile")
    async def bo_reconcile(user: DemoUser = Depends(require_roles("admin"))):
        return await reconciler.reconcile_once()

    @app.post("/api/backoffice/purge")
    async def bo_purge(user: DemoUser = Depends(require_roles("admin"))):
        return run_retention_purge()

    @app.get("/api/backoffice/config")
    async def bo_config(user: DemoUser = Depends(require_roles("admin"))):
        return {
            "markets": {k: v.model_dump() for k, v in config.markets.items()},
            "intents_count": len(config.intents.intents),
            "provisional_intents": config.intents.provisional,
            "provisional_categories": config.c4c_categories.provisional,
        }

    @app.get("/api/backoffice/faults")
    async def bo_get_faults(user: DemoUser = Depends(require_roles("admin"))):
        async with httpx.AsyncClient(base_url=settings.mock_c4c_url, timeout=5.0) as client:
            r = await client.get("/_admin/faults")
            return r.json()

    @app.post("/api/backoffice/faults")
    async def bo_set_faults(req: FaultToggleRequest, user: DemoUser = Depends(require_roles("admin"))):
        async with httpx.AsyncClient(base_url=settings.mock_c4c_url, timeout=5.0) as client:
            r = await client.post("/_admin/faults", json=req.model_dump())
            return r.json()

    return app


app = create_app()
