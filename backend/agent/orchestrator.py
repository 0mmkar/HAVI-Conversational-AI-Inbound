"""Deterministic Conversation Orchestrator State Machine (REQ-ARCH-01, Section 5)."""

from __future__ import annotations

import re
import time
import uuid
from datetime import date, datetime, timedelta
from typing import Any
from pydantic import BaseModel, Field

from backend.adapters.c4c import C4CError
from backend.adapters.clock import is_in_service_hours, next_working_day
from backend.adapters.llm import ClassificationResult, LLMProvider
from backend.agent.i18n import t
from backend.agent.tools import AgentToolBox
from backend.config.loader import ConfigBundle
from backend.config.models import IntentDefinition, MarketConfig
from backend.repositories.runtime_repos import OutboxRepo, SessionRepo, TranscriptStore


class ConversationState(BaseModel):
    interaction_id: str
    market: str
    language: str
    state: str = "START"  # START, GREETING, IDENTIFY, CAPTURE_INTENT, COLLECT_SLOTS, READ_BACK, DUPLICATE_CHECK, SR_WRITE, NEXT_REQUEST, HANDOVER, CLOSE, END
    turn_index: int = 0
    simulated_caller_phone: str | None = None
    simulated_datetime: str | None = None
    simulate_transfer_failure: bool = False
    transfer_failure_probability: float = 0.0
    in_service_hours: bool = True

    # Identification
    identification_status: str = "PENDING"  # PENDING | PROPOSED | CONFIRMED | DUMMY | REJECTED
    identification_attempts: int = 0
    proposed_customer: dict[str, Any] | None = None
    confirmed_customer: dict[str, Any] | None = None
    dummy_captured_details: dict[str, Any] = Field(default_factory=dict)

    # Active Request
    current_intent: str | None = None
    slots: dict[str, Any] = Field(default_factory=dict)
    lookups_performed: dict[str, Any] = Field(default_factory=dict)
    readback_attempts: int = 0
    readback_status: str = "PENDING"  # PENDING | CONFIRMED | FAILED_MAX | BYPASSED_FOR_HUMAN_OR_ABANDON
    awaiting_assortment_confirm: bool = False
    parked_requests: list[dict[str, Any]] = Field(default_factory=list)

    # Multi-request & SRs
    request_seq: int = 0
    created_sr_ids: list[str] = Field(default_factory=list)
    updated_sr_ids: list[str] = Field(default_factory=list)

    # Sentiment & Control
    consecutive_negative_turns: int = 0
    out_of_scope_count: int = 0
    last_agent_message: str = ""
    handover_reason: str | None = None
    ended: bool = False


class TurnResponse(BaseModel):
    interaction_id: str
    text: str
    state: str
    ended: bool
    debug: dict[str, Any] = Field(default_factory=dict)


class ConversationOrchestrator:
    """Enforces all business gates P1-P8 in code; LLM proposes, state machine decides."""

    def __init__(
        self,
        config: ConfigBundle,
        tools: AgentToolBox,
        llm: LLMProvider,
        transcripts: TranscriptStore,
        sessions: SessionRepo,
        outbox: OutboxRepo,
        sr_update_enabled: bool = True,
    ) -> None:
        self.config = config
        self.tools = tools
        self.llm = llm
        self.transcripts = transcripts
        self.sessions = sessions
        self.outbox = outbox
        self.sr_update_enabled = sr_update_enabled

    def _mkt(self, state: ConversationState) -> MarketConfig:
        return self.config.get_market(state.market)

    def _holidays(self, state: ConversationState):
        return self.config.holidays[state.market]

    def _record_decision(
        self,
        state: ConversationState,
        from_state: str,
        to_state: str,
        reason: str,
        decisions_log: list[dict[str, Any]],
    ) -> None:
        decisions_log.append({"from": from_state, "to": to_state, "reason": reason})
        self.tools.publish_event(
            event_type="agent.decision",
            interaction_id=state.interaction_id,
            market=state.market,
            state=to_state,
            payload={"from": from_state, "to": to_state, "reason": reason},
        )

    async def start_session(
        self,
        market: str,
        simulated_caller_phone: str | None = None,
        simulated_datetime: str | None = None,
        simulate_transfer_failure: bool = False,
        transfer_failure_probability: float = 0.0,
    ) -> TurnResponse:
        mkt_cfg = self.config.get_market(market)
        interaction_id = str(uuid.uuid4())
        now_dt = self.tools.clock(mkt_cfg.timezone)
        in_hours = is_in_service_hours(now_dt, mkt_cfg, self.config.holidays[mkt_cfg.market_code])

        state = ConversationState(
            interaction_id=interaction_id,
            market=mkt_cfg.market_code,
            language=mkt_cfg.language,
            state="GREETING",
            simulated_caller_phone=simulated_caller_phone,
            simulated_datetime=simulated_datetime,
            simulate_transfer_failure=simulate_transfer_failure,
            transfer_failure_probability=transfer_failure_probability,
            in_service_hours=in_hours,
        )

        self.tools.publish_event(
            event_type="conversation.started",
            interaction_id=interaction_id,
            market=state.market,
            state="GREETING",
            payload={"in_service_hours": in_hours, "has_caller_phone": bool(simulated_caller_phone)},
        )

        # REQ-GRT-01: Opening notice is a statement, then immediately start identification (REQ-ID-01)
        tool_calls_log: list[dict[str, Any]] = []
        decisions_log: list[dict[str, Any]] = []
        greeting = mkt_cfg.opening_notice
        id_prompt = await self._begin_identification(state, tool_calls_log, decisions_log)

        full_text = f"{greeting} {id_prompt}".strip()
        state.last_agent_message = full_text
        state.turn_index += 1

        self.transcripts.append_turn(
            interaction_id=interaction_id,
            market=state.market,
            turn_index=state.turn_index,
            role="agent",
            text=full_text,
            state=state.state,
            tool_calls=tool_calls_log,
            decisions=decisions_log,
        )
        self.sessions.save_state(
            interaction_id=interaction_id,
            market=state.market,
            language=state.language,
            state_dict=state.model_dump(),
            simulated_caller_phone=simulated_caller_phone,
            simulated_datetime=simulated_datetime,
        )
        return self._build_response(state, full_text, tool_calls_log)

    async def _begin_identification(
        self,
        state: ConversationState,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        old = state.state
        state.state = "IDENTIFY"
        self._record_decision(state, old, "IDENTIFY", "start_identification", decisions_log)

        if state.simulated_caller_phone:
            matches = self.tools.customer_lookup(
                phone=state.simulated_caller_phone, market=state.market
            )
            tool_calls_log.append(
                {
                    "tool": "customer_lookup",
                    "input": {"phone": "[MASKED]", "market": state.market},
                    "output_count": len(matches),
                }
            )
            active_matches = [m for m in matches if m.get("active", True)]
            if len(active_matches) == 1:
                cust = active_matches[0]
                state.proposed_customer = cust
                state.identification_status = "PROPOSED"
                self.tools.publish_event(
                    event_type="identification.proposed",
                    interaction_id=state.interaction_id,
                    market=state.market,
                    state="IDENTIFY",
                    payload={"customer_id": cust["sap_customer_number"]},
                )
                # REQ-ID-08: Disclose ONLY customer number, city, street
                return t(
                    state.language,
                    "propose_customer",
                    num=cust["sap_customer_number"],
                    city=cust["city"],
                    street=f"{cust['street']} {cust['house_number']}",
                )
            if len(active_matches) > 1:
                # REQ-ID-03: Shared phone line -> never pick one
                return t(state.language, "ask_disambiguate")

        return t(state.language, "ask_identifier")

    async def handle_turn(self, interaction_id: str, user_text: str) -> TurnResponse:
        t0 = time.perf_counter()
        raw_state = self.sessions.load_state(interaction_id)
        if not raw_state:
            raise KeyError(f"Session {interaction_id} not found")
        state = ConversationState.model_validate(raw_state)

        if state.ended:
            return self._build_response(state, state.last_agent_message, [])

        state.turn_index += 1
        self.transcripts.append_turn(
            interaction_id=interaction_id,
            market=state.market,
            turn_index=state.turn_index,
            role="caller",
            text=user_text,
            state=state.state,
        )

        tool_calls_log: list[dict[str, Any]] = []
        decisions_log: list[dict[str, Any]] = []
        llm_t0 = time.perf_counter()

        # Run classifier / control check on caller turn
        mkt_cfg = self._mkt(state)
        enabled_defs = [
            i.model_dump()
            for i in self.config.intents.intents
            if i.id in mkt_cfg.enabled_intents and state.market in i.enabled_markets
        ]
        clf = await self.llm.classify_and_extract(
            utterance=user_text,
            market_code=state.market,
            language=state.language,
            enabled_intents=enabled_defs,
            current_intent=state.current_intent,
            current_slots=state.slots,
        )
        llm_ms = (time.perf_counter() - llm_t0) * 1000.0

        # Update sentiment tracker (REQ-HO-01e)
        if clf.sentiment_score <= -0.4:
            state.consecutive_negative_turns += 1
        else:
            state.consecutive_negative_turns = 0

        reply = await self._route_turn(
            state, user_text, clf, tool_calls_log, decisions_log
        )

        total_ms = (time.perf_counter() - t0) * 1000.0
        self.tools.publish_event(
            event_type="latency.turn",
            interaction_id=interaction_id,
            market=state.market,
            state=state.state,
            payload={"llm_ms": round(llm_ms, 2), "total_ms": round(total_ms, 2)},
        )

        state.last_agent_message = reply
        state.turn_index += 1
        self.transcripts.append_turn(
            interaction_id=interaction_id,
            market=state.market,
            turn_index=state.turn_index,
            role="agent",
            text=reply,
            state=state.state,
            tool_calls=tool_calls_log,
            llm_output=clf.model_dump(),
            decisions=decisions_log,
            handover_reason=state.handover_reason,
        )
        self.sessions.save_state(
            interaction_id=interaction_id,
            market=state.market,
            language=state.language,
            state_dict=state.model_dump(),
            status="ENDED" if state.ended else "ACTIVE",
        )
        return self._build_response(state, reply, tool_calls_log)

    async def end_call(self, interaction_id: str) -> TurnResponse:
        """Triggered by 'End call' button or inactivity timeout (REQ-SR-05)."""
        raw_state = self.sessions.load_state(interaction_id)
        if not raw_state:
            raise KeyError(f"Session {interaction_id} not found")
        state = ConversationState.model_validate(raw_state)
        if state.ended:
            return self._build_response(state, state.last_agent_message, [])

        tool_calls_log: list[dict[str, Any]] = []
        decisions_log: list[dict[str, Any]] = []
        reply = await self._handle_abandonment(state, tool_calls_log, decisions_log, reason="ABANDONED")
        state.last_agent_message = reply
        state.turn_index += 1
        self.transcripts.append_turn(
            interaction_id=interaction_id,
            market=state.market,
            turn_index=state.turn_index,
            role="agent",
            text=reply,
            state=state.state,
            tool_calls=tool_calls_log,
            decisions=decisions_log,
        )
        self.sessions.save_state(
            interaction_id=interaction_id,
            market=state.market,
            language=state.language,
            state_dict=state.model_dump(),
            status="ENDED",
        )
        return self._build_response(state, reply, tool_calls_log)

    async def _route_turn(
        self,
        state: ConversationState,
        user_text: str,
        clf: ClassificationResult,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        mkt_cfg = self._mkt(state)

        # Global control interrupts (REQ-CC-01..03)
        if clf.is_prompt_injection:
            return t(state.language, "injection_refusal")

        if clf.is_language_switch and not mkt_cfg.allow_language_switch:
            return t(state.language, "lang_switch_refusal")

        if clf.is_repeat_or_clarify and state.last_agent_message:
            return t(state.language, "repeat_prompt", last_msg=state.last_agent_message)

        if clf.is_abandonment:
            return await self._handle_abandonment(state, tool_calls_log, decisions_log, reason="ABANDONED")

        # Global human request (REQ-HO-01d, REQ-HO-08)
        if clf.is_human_request:
            return await self._trigger_human_path(
                state,
                reason="HUMAN_REQUESTED",
                intent_id=state.current_intent or "REQUEST_HUMAN",
                user_text=user_text,
                tool_calls_log=tool_calls_log,
                decisions_log=decisions_log,
            )

        # Global sentiment escalation (REQ-HO-01e)
        if (
            clf.sentiment_score <= mkt_cfg.sentiment_threshold.strong_negative_score
            or state.consecutive_negative_turns >= mkt_cfg.sentiment_threshold.consecutive_negative_turns
        ):
            self.tools.publish_event(
                event_type="sentiment.escalation",
                interaction_id=state.interaction_id,
                market=state.market,
                state=state.state,
                payload={"sentiment_score": clf.sentiment_score},
            )
            return await self._trigger_human_path(
                state,
                reason="SENTIMENT_ESCALATION",
                intent_id=state.current_intent or "COMPLAINT_DISPUTE",
                user_text=user_text,
                tool_calls_log=tool_calls_log,
                decisions_log=decisions_log,
            )

        # Global sensitivity / food safety / urgency (REQ-URG-01, REQ-SENS-01)
        if clf.sensitivity_flags or clf.intent_id in ("QUALITY_FOOD_SAFETY", "COMPLAINT_DISPUTE", "URGENT_ISSUE"):
            reason = "SENSITIVE_OR_FOOD_SAFETY" if clf.sensitivity_flags or clf.intent_id != "URGENT_ISSUE" else "URGENT_REQUEST"
            return await self._trigger_human_path(
                state,
                reason=reason,
                intent_id=clf.intent_id if clf.intent_id != "UNKNOWN" else "QUALITY_FOOD_SAFETY",
                user_text=user_text,
                tool_calls_log=tool_calls_log,
                decisions_log=decisions_log,
            )

        # State-specific routing
        if state.state == "IDENTIFY":
            return await self._handle_identify(state, user_text, tool_calls_log, decisions_log)

        if state.state == "CAPTURE_INTENT":
            return await self._handle_capture_intent(state, user_text, clf, tool_calls_log, decisions_log)

        if state.state == "COLLECT_SLOTS":
            return await self._handle_collect_slots(state, user_text, clf, tool_calls_log, decisions_log)

        if state.state == "READ_BACK":
            return await self._handle_readback(state, user_text, clf, tool_calls_log, decisions_log)

        if state.state == "NEXT_REQUEST":
            return await self._handle_next_request(state, user_text, clf, tool_calls_log, decisions_log)

        return t(state.language, "out_of_scope")

    async def _handle_identify(
        self,
        state: ConversationState,
        user_text: str,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        mkt_cfg = self._mkt(state)

        # If we proposed a phone-matched customer, check yes/no (REQ-ID-02, REQ-ID-09)
        if state.identification_status == "PROPOSED" and state.proposed_customer:
            yn = await self.llm.detect_yes_no(user_text, state.language)
            if yn.decision == "YES":
                state.confirmed_customer = state.proposed_customer
                state.identification_status = "CONFIRMED"
                self.tools.publish_event(
                    event_type="identification.confirmed",
                    interaction_id=state.interaction_id,
                    market=state.market,
                    state="IDENTIFY",
                    payload={"customer_id": state.confirmed_customer["sap_customer_number"]},
                )
                state.state = "CAPTURE_INTENT"
                self._record_decision(state, "IDENTIFY", "CAPTURE_INTENT", "customer_confirmed", decisions_log)
                return t(state.language, "ask_request")
            elif yn.decision in ("NO", "CORRECTION"):
                state.proposed_customer = None
                state.identification_status = "REJECTED"
                self.tools.publish_event(
                    event_type="identification.rejected",
                    interaction_id=state.interaction_id,
                    market=state.market,
                    state="IDENTIFY",
                    payload={},
                )
                state.identification_attempts += 1
                return t(state.language, "ask_identifier")

        # Otherwise, extract SAP customer number or alias/address
        num_match = re.search(rf"\b({state.market}\d{{5,8}})\b", user_text.upper())
        if num_match:
            matches = self.tools.customer_lookup(sap_customer_number=num_match.group(1))
            tool_calls_log.append(
                {"tool": "customer_lookup", "input": {"sap_customer_number": num_match.group(1)}, "output_count": len(matches)}
            )
            if matches:
                cust = matches[0]
                if not cust.get("active", True):
                    # REQ-ID-10: Inactive customer -> Dummy fallback
                    return self._enter_dummy_fallback(state, user_text, "inactive_customer", decisions_log)
                if state.proposed_customer and state.proposed_customer["sap_customer_number"] == cust["sap_customer_number"]:
                    state.confirmed_customer = cust
                    state.identification_status = "CONFIRMED"
                    self.tools.publish_event(
                        event_type="identification.confirmed",
                        interaction_id=state.interaction_id,
                        market=state.market,
                        state="IDENTIFY",
                        payload={"customer_id": cust["sap_customer_number"]},
                    )
                    state.state = "CAPTURE_INTENT"
                    self._record_decision(state, "IDENTIFY", "CAPTURE_INTENT", "customer_confirmed_by_number", decisions_log)
                    return t(state.language, "ask_request")
                # Propose customer with number + city + street (REQ-ID-05, REQ-ID-08)
                state.proposed_customer = cust
                state.identification_status = "PROPOSED"
                return t(
                    state.language,
                    "propose_customer",
                    num=cust["sap_customer_number"],
                    city=cust["city"],
                    street=f"{cust['street']} {cust['house_number']}",
                )

        # Try alias/address search
        matches = self.tools.customer_lookup(query=user_text, market=state.market)
        tool_calls_log.append(
            {"tool": "customer_lookup", "input": {"query": "[MASKED]", "market": state.market}, "output_count": len(matches)}
        )
        active_matches = [m for m in matches if m.get("active", True)]
        if len(active_matches) == 1:
            cust = active_matches[0]
            state.proposed_customer = cust
            state.identification_status = "PROPOSED"
            return t(
                state.language,
                "propose_customer",
                num=cust["sap_customer_number"],
                city=cust["city"],
                street=f"{cust['street']} {cust['house_number']}",
            )
        if len(active_matches) > 1:
            state.identification_attempts += 1
            if state.identification_attempts >= mkt_cfg.identification.max_attempts:
                return self._enter_dummy_fallback(state, user_text, "ambiguous_after_max_attempts", decisions_log)
            return t(state.language, "ask_disambiguate")

        state.identification_attempts += 1
        if state.identification_attempts >= mkt_cfg.identification.max_attempts:
            return self._enter_dummy_fallback(state, user_text, "not_found_after_max_attempts", decisions_log)
        return t(state.language, "ask_identifier")

    def _enter_dummy_fallback(
        self,
        state: ConversationState,
        raw_details: str,
        reason: str,
        decisions_log: list[dict[str, Any]],
    ) -> str:
        state.identification_status = "DUMMY"
        state.dummy_captured_details = {
            "raw_caller_info": raw_details,
            "simulated_phone": state.simulated_caller_phone or "",
            "reason": reason,
        }
        self.tools.publish_event(
            event_type="identification.dummy_fallback",
            interaction_id=state.interaction_id,
            market=state.market,
            state="CAPTURE_INTENT",
            payload={"reason": reason},
        )
        state.state = "CAPTURE_INTENT"
        self._record_decision(state, "IDENTIFY", "CAPTURE_INTENT", f"dummy_fallback:{reason}", decisions_log)
        return t(state.language, "dummy_fallback")

    async def _handle_capture_intent(
        self,
        state: ConversationState,
        user_text: str,
        clf: ClassificationResult,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        mkt_cfg = self._mkt(state)

        # If Dummy customer just gave their name/restaurant/address, store it
        if state.identification_status == "DUMMY" and "restaurant_details" not in state.dummy_captured_details:
            state.dummy_captured_details["restaurant_details"] = user_text

        intent_def = self.config.intents.get_intent(clf.intent_id)
        if (
            clf.intent_id in ("UNKNOWN", "UNSUPPORTED")
            or intent_def is None
            or intent_def.id not in mkt_cfg.enabled_intents
            or state.market not in intent_def.enabled_markets
        ):
            if clf.intent_id == "UNKNOWN" and state.out_of_scope_count < 1:
                state.out_of_scope_count += 1
                return t(state.language, "out_of_scope")

            self.tools.publish_event(
                event_type="intent.unsupported",
                interaction_id=state.interaction_id,
                market=state.market,
                state=state.state,
                payload={"classified_as": clf.intent_id},
            )
            return await self._handle_unsupported_intent(state, user_text, tool_calls_log, decisions_log)

        self.tools.publish_event(
            event_type="intent.classified",
            interaction_id=state.interaction_id,
            market=state.market,
            state=state.state,
            payload={"intent_id": intent_def.id},
        )

        # FAQ check (REQ-INFO-03: empty by default -> unsupported)
        if intent_def.id == "FAQ":
            faq_hit = self.tools.faq_lookup(market=state.market, query=user_text)
            tool_calls_log.append({"tool": "faq_lookup", "input": {"market": state.market}, "found": bool(faq_hit)})
            if not faq_hit:
                return await self._handle_unsupported_intent(state, user_text, tool_calls_log, decisions_log)
            state.current_intent = intent_def.id
            state.lookups_performed["faq"] = faq_hit
            state.readback_status = "CONFIRMED"
            sr_msg = await self._write_sr_and_advance(state, intent_def, tool_calls_log, decisions_log)
            return f"{faq_hit['answer']} {sr_msg}"

        # ORDER_STATUS_INFO guard (REQ-INT-03)
        if intent_def.id == "ORDER_STATUS_INFO" and not intent_def.order_lookup_approved:
            return await self._handle_unsupported_intent(state, user_text, tool_calls_log, decisions_log)

        state.current_intent = intent_def.id
        state.slots = dict(clf.slots)
        state.lookups_performed = {}
        state.readback_attempts = 0
        state.readback_status = "PENDING"

        # Check urgency rules (REQ-URG-01)
        if intent_def.urgency_rules:
            kw_list = intent_def.urgency_rules.keywords.get(state.language, [])
            if any(k in user_text.lower() for k in kw_list) or clf.urgency_signals:
                return await self._trigger_human_path(
                    state,
                    reason="URGENT_REQUEST",
                    intent_id=intent_def.id,
                    user_text=user_text,
                    tool_calls_log=tool_calls_log,
                    decisions_log=decisions_log,
                    priority=intent_def.urgency_rules.priority,
                )

        # INFO intents that need no extra slots
        if intent_def.handling_type == "INFO" and not intent_def.required_slots:
            return await self._handle_info_intent(state, intent_def, tool_calls_log, decisions_log)

        state.state = "COLLECT_SLOTS"
        self._record_decision(state, "CAPTURE_INTENT", "COLLECT_SLOTS", f"intent:{intent_def.id}", decisions_log)
        return await self._advance_slot_collection(state, intent_def, tool_calls_log, decisions_log)

    async def _handle_collect_slots(
        self,
        state: ConversationState,
        user_text: str,
        clf: ClassificationResult,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        # Handle topic change (REQ-CC-01)
        if clf.is_topic_change and clf.intent_id not in ("UNKNOWN", state.current_intent):
            state.parked_requests.append(
                {
                    "intent": state.current_intent,
                    "slots": dict(state.slots),
                    "lookups": dict(state.lookups_performed),
                }
            )
            state.current_intent = None
            state.slots = {}
            state.state = "CAPTURE_INTENT"
            return await self._handle_capture_intent(state, user_text, clf, tool_calls_log, decisions_log)

        # Handle assortment confirmation if asked
        if state.awaiting_assortment_confirm:
            yn = await self.llm.detect_yes_no(user_text, state.language)
            state.awaiting_assortment_confirm = False
            if yn.decision == "NO":
                state.slots.pop("items", None)

        intent_def = self.config.intents.get_intent(state.current_intent or "")
        if not intent_def:
            return await self._handle_unsupported_intent(state, user_text, tool_calls_log, decisions_log)

        # Merge newly extracted slots
        for k, v in clf.slots.items():
            if v:
                state.slots[k] = v

        # Fallback: if a required string slot is missing and user replied directly, store user_text
        for s_def in intent_def.required_slots:
            if s_def.name not in state.slots and s_def.type == "string":
                state.slots[s_def.name] = user_text
                break

        return await self._advance_slot_collection(state, intent_def, tool_calls_log, decisions_log)

    async def _advance_slot_collection(
        self,
        state: ConversationState,
        intent_def: IntentDefinition,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        # Validate slots against approved sources (REQ-INT-03)
        cust_num = state.confirmed_customer["sap_customer_number"] if state.confirmed_customer else None

        if cust_num and "delivery_date" in state.slots and "route_plan" not in state.lookups_performed:
            raw_d = str(state.slots["delivery_date"])
            now_d = self.tools.clock(self._mkt(state).timezone).date()
            if raw_d == "tomorrow":
                target_d = now_d + timedelta(days=1)
            elif raw_d == "today":
                target_d = now_d
            else:
                try:
                    target_d = date.fromisoformat(raw_d)
                except ValueError:
                    target_d = now_d + timedelta(days=1)
            rp = self.tools.route_plan_lookup(
                customer_number=cust_num, holidays=self._holidays(state), target_date=target_d
            )
            tool_calls_log.append({"tool": "route_plan_lookup", "input": {"date": target_d.isoformat()}, "output": rp})
            state.lookups_performed["route_plan"] = rp

        if cust_num and "items" in state.slots and "assortment" not in state.lookups_performed:
            items = state.slots["items"]
            if isinstance(items, list) and items:
                item_name = str(items[0].get("name", ""))
                assort = self.tools.assortment_lookup(
                    customer_number=cust_num, query_name=item_name, language=state.language
                )
                tool_calls_log.append({"tool": "assortment_lookup", "input": {"item": item_name}, "output": assort})
                state.lookups_performed["assortment"] = assort
                if not assort.get("in_assortment", False) and intent_def.id != "ASSORTMENT_INFO":
                    state.awaiting_assortment_confirm = True
                    return t(state.language, "not_in_assortment", item=item_name)

        if intent_def.id == "ASSORTMENT_INFO" and "items" in state.slots:
            return await self._handle_info_intent(state, intent_def, tool_calls_log, decisions_log)

        # Ask next missing required slot
        for s_def in intent_def.required_slots:
            if s_def.name not in state.slots or not state.slots[s_def.name]:
                return s_def.clarification_question.get(state.language, s_def.clarification_question["de"])

        # All slots collected -> move to READ_BACK (REQ-RB-01)
        state.state = "READ_BACK"
        self._record_decision(state, "COLLECT_SLOTS", "READ_BACK", "all_slots_collected", decisions_log)
        summary = await self.llm.generate_summary(
            language=state.language,
            intent_id=intent_def.id,
            slots=state.slots,
            lookups=state.lookups_performed,
            customer_label=cust_num or "DUMMY",
        )
        state.lookups_performed["draft_summary"] = summary
        return t(state.language, "readback", summary=summary)

    async def _handle_readback(
        self,
        state: ConversationState,
        user_text: str,
        clf: ClassificationResult,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        mkt_cfg = self._mkt(state)
        yn = await self.llm.detect_yes_no(user_text, state.language)
        intent_def = self.config.intents.get_intent(state.current_intent or "")
        assert intent_def is not None

        if yn.decision == "YES":
            state.readback_status = "CONFIRMED"
            self.tools.publish_event(
                event_type="readback.confirmed",
                interaction_id=state.interaction_id,
                market=state.market,
                state="READ_BACK",
                payload={"intent": intent_def.id},
            )
            return await self._write_sr_and_advance(state, intent_def, tool_calls_log, decisions_log)

        state.readback_attempts += 1
        self.tools.publish_event(
            event_type="readback.rejected",
            interaction_id=state.interaction_id,
            market=state.market,
            state="READ_BACK",
            payload={"attempt": state.readback_attempts},
        )

        if state.readback_attempts >= mkt_cfg.readback_max:
            # REQ-RB-04: Max read-backs reached -> create unconfirmed SR -> handover (in hours) or close (after hours)
            state.readback_status = "FAILED_MAX"
            self.tools.publish_event(
                event_type="readback.max_reached",
                interaction_id=state.interaction_id,
                market=state.market,
                state="READ_BACK",
                payload={"attempts": state.readback_attempts},
            )
            return await self._trigger_human_path(
                state,
                reason="READBACK_MAX_REACHED",
                intent_id=intent_def.id,
                user_text=user_text,
                tool_calls_log=tool_calls_log,
                decisions_log=decisions_log,
                flag_unconfirmed=True,
            )

        # Correction loop (REQ-RB-03)
        if clf.slots:
            for k, v in clf.slots.items():
                if v:
                    state.slots[k] = v
            summary = await self.llm.generate_summary(
                language=state.language,
                intent_id=intent_def.id,
                slots=state.slots,
                lookups=state.lookups_performed,
                customer_label=(state.confirmed_customer["sap_customer_number"] if state.confirmed_customer else "DUMMY"),
            )
            return t(state.language, "readback", summary=summary)

        state.state = "COLLECT_SLOTS"
        return t(state.language, "ask_correction")

    async def _handle_info_intent(
        self,
        state: ConversationState,
        intent_def: IntentDefinition,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        cust_num = state.confirmed_customer["sap_customer_number"] if state.confirmed_customer else None
        answer = ""

        if intent_def.id == "NEXT_DELIVERY_INFO" and cust_num:
            now_d = self.tools.clock(self._mkt(state).timezone).date()
            nxt = self.tools.route_plan_lookup(
                customer_number=cust_num, holidays=self._holidays(state), from_date=now_d
            )
            tool_calls_log.append({"tool": "route_plan_lookup", "input": {"customer": cust_num}, "output": nxt})
            state.lookups_performed["next_delivery"] = nxt
            answer = t(state.language, "next_delivery", date=nxt.get("date", "-"), window=nxt.get("window", "-"))

        elif intent_def.id == "ASSORTMENT_INFO" and cust_num:
            items = state.slots.get("items", [])
            item_name = str(items[0]["name"]) if items else ""
            res = self.tools.assortment_lookup(
                customer_number=cust_num, query_name=item_name, language=state.language
            )
            tool_calls_log.append({"tool": "assortment_lookup", "input": {"item": item_name}, "output": res})
            state.lookups_performed["assortment"] = res
            if res.get("in_assortment"):
                answer = t(state.language, "in_assortment", item=res.get("localized_name", item_name), mat=res.get("material_number", ""))
            else:
                answer = t(state.language, "not_in_assortment", item=item_name)

        elif intent_def.id == "EXISTING_REQUEST_STATUS" and cust_num:
            srs = await self.tools.sr_query(customer=cust_num, status="OPEN")
            tool_calls_log.append({"tool": "sr_query", "input": {"customer": cust_num}, "output_count": len(srs)})
            state.lookups_performed["open_srs"] = [s["id"] for s in srs]
            if srs:
                sr_list = ", ".join(f"#{s['id']} ({s['created_at'][:10]}: {s['status']})" for s in srs[:5])
                answer = t(state.language, "existing_srs", sr_list=sr_list)
            else:
                answer = t(state.language, "no_open_srs")

        # REQ-INFO-04: Info requests still create an SR
        state.readback_status = "CONFIRMED"
        sr_msg = await self._write_sr_and_advance(state, intent_def, tool_calls_log, decisions_log)
        return f"{answer} {sr_msg}".strip()

    async def _write_sr_and_advance(
        self,
        state: ConversationState,
        intent_def: IntentDefinition,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
        flag_unconfirmed: bool = False,
        flag_unsupported: bool = False,
        handover_reason: str | None = None,
        priority: str = "NORMAL",
    ) -> str:
        mkt_cfg = self._mkt(state)
        state.state = "DUPLICATE_CHECK"
        s_cat, i_cat, c_cat = self._resolve_categories(intent_def, state.slots)

        # REQ-DUP-02 / REQ-DUP-03: Business duplicate check for confirmed customers only
        if state.identification_status == "CONFIRMED" and state.confirmed_customer:
            cust_num = state.confirmed_customer["sap_customer_number"]
            cutoff = (
                self.tools.clock(mkt_cfg.timezone) - timedelta(days=mkt_cfg.duplicate_window_days)
            ).isoformat()
            try:
                existing = await self.tools.sr_query(
                    customer=cust_num,
                    status="OPEN",
                    service_category=s_cat,
                    incident_category=i_cat,
                    created_after=cutoff,
                )
            except C4CError:
                existing = []

            if existing:
                dup = existing[0]
                self.tools.publish_event(
                    event_type="duplicate.found",
                    interaction_id=state.interaction_id,
                    market=state.market,
                    state="DUPLICATE_CHECK",
                    payload={"existing_sr_id": dup["id"]},
                )
                if self.sr_update_enabled:
                    try:
                        note_text = f"Follow-up ({state.interaction_id}): {state.slots}"
                        await self.tools.sr_update(
                            sr_id=dup["id"],
                            patch={
                                "append_note": {
                                    "timestamp": self.tools.clock(mkt_cfg.timezone).isoformat(),
                                    "author": "AI_AGENT",
                                    "text": note_text,
                                }
                            },
                        )
                        state.updated_sr_ids.append(dup["id"])
                        self.tools.publish_event(
                            event_type="sr.updated",
                            interaction_id=state.interaction_id,
                            market=state.market,
                            state="SR_WRITE",
                            payload={"sr_id": dup["id"]},
                        )
                        return await self._after_sr_written(
                            state,
                            t(state.language, "duplicate_found", sr_id=dup["id"], date=dup["created_at"][:10]),
                            decisions_log,
                        )
                    except C4CError:
                        pass  # Fall through to REQ-DUP-05 fallback
                # REQ-DUP-05: Fallback create new SR with duplicate_of_sr_id
                return await self._create_new_sr(
                    state, intent_def, s_cat, i_cat, c_cat, tool_calls_log, decisions_log,
                    duplicate_of_sr_id=dup["id"],
                    flag_unconfirmed=flag_unconfirmed,
                    flag_unsupported=flag_unsupported,
                    handover_reason=handover_reason,
                    priority=priority,
                )
            else:
                self.tools.publish_event(
                    event_type="duplicate.none",
                    interaction_id=state.interaction_id,
                    market=state.market,
                    state="DUPLICATE_CHECK",
                    payload={},
                )

        return await self._create_new_sr(
            state, intent_def, s_cat, i_cat, c_cat, tool_calls_log, decisions_log,
            flag_unconfirmed=flag_unconfirmed,
            flag_unsupported=flag_unsupported,
            handover_reason=handover_reason,
            priority=priority,
        )

    async def _create_new_sr(
        self,
        state: ConversationState,
        intent_def: IntentDefinition,
        s_cat: str,
        i_cat: str,
        c_cat: str,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
        duplicate_of_sr_id: str | None = None,
        flag_unconfirmed: bool = False,
        flag_unsupported: bool = False,
        handover_reason: str | None = None,
        priority: str = "NORMAL",
    ) -> str:
        mkt_cfg = self._mkt(state)
        state.state = "SR_WRITE"
        state.request_seq += 1
        idem_key = f"{state.interaction_id}:{state.request_seq}"

        cust_id = (
            state.confirmed_customer["sap_customer_number"]
            if state.confirmed_customer
            else mkt_cfg.dummy_customer_id
        )
        is_dummy = state.identification_status == "DUMMY"
        summary = await self.llm.generate_summary(
            language=state.language,
            intent_id=intent_def.id,
            slots=state.slots,
            lookups=state.lookups_performed,
            customer_label=cust_id,
        )
        queue_target = mkt_cfg.transfer_targets.get(intent_def.routing_queue)
        owner_team = queue_target.team_name if queue_target else intent_def.routing_queue

        payload = {
            "customer_id": cust_id,
            "is_dummy_customer": is_dummy,
            "dummy_captured_details": state.dummy_captured_details if is_dummy else {},
            "service_category": s_cat,
            "incident_category": i_cat,
            "cause_category": c_cat,
            "subject": f"[{state.market}] {intent_def.display_name.get(state.language, intent_def.id)}",
            "summary": summary,
            "priority": priority,
            "status": "OPEN",
            "channel": "PHONE",
            "origin": "AI_AGENT",
            "routing_queue": intent_def.routing_queue,
            "owner_team": owner_team,
            "interaction_id": state.interaction_id,
            "related_sr_ids": list(state.created_sr_ids),
            "duplicate_of_sr_id": duplicate_of_sr_id,
            "handover_reason": handover_reason,
            "flag_unconfirmed": flag_unconfirmed,
            "flag_callback_required": False,
            "flag_unsupported_intent": flag_unsupported,
            "lookups_performed": state.lookups_performed,
            "transcript_ref": state.interaction_id,
            "notes": [
                {
                    "timestamp": self.tools.clock(mkt_cfg.timezone).isoformat(),
                    "author": "AI_AGENT",
                    "text": summary,
                }
            ],
            "market": state.market,
            "language": state.language,
        }

        try:
            sr = await self.tools.sr_create(
                payload=payload,
                idempotency_key=idem_key,
                identification_status=state.identification_status,
                readback_status=state.readback_status,
            )
            sr_id = sr["id"]
            state.created_sr_ids.append(sr_id)
            tool_calls_log.append({"tool": "sr_create", "idempotency_key": idem_key, "sr_id": sr_id})
            self.tools.publish_event(
                event_type="sr.created",
                interaction_id=state.interaction_id,
                market=state.market,
                state="SR_WRITE",
                payload={"sr_id": sr_id, "intent": intent_def.id},
            )
            msg = (
                t(state.language, "closing_single", sr_id=sr_id, sla=mkt_cfg.service_level_text)
                if mkt_cfg.read_sr_number
                else t(state.language, "outbox_fallback")
            )
            return await self._after_sr_written(state, msg, decisions_log)
        except C4CError as exc:
            # REQ-SR-06: Write failure contingency -> outbox
            self.outbox.enqueue(
                idempotency_key=idem_key,
                interaction_id=state.interaction_id,
                market=state.market,
                payload=payload,
                last_error=str(exc),
            )
            self.tools.publish_event(
                event_type="sr.create_failed",
                interaction_id=state.interaction_id,
                market=state.market,
                state="SR_WRITE",
                payload={"idempotency_key": idem_key},
            )
            return await self._after_sr_written(state, t(state.language, "outbox_fallback"), decisions_log)

    async def _after_sr_written(
        self,
        state: ConversationState,
        base_msg: str,
        decisions_log: list[dict[str, Any]],
    ) -> str:
        mkt_cfg = self._mkt(state)
        # If there is a parked request (topic change), return to it (REQ-CC-01)
        if state.parked_requests:
            parked = state.parked_requests.pop(0)
            state.current_intent = parked["intent"]
            state.slots = parked["slots"]
            state.lookups_performed = parked["lookups"]
            state.state = "COLLECT_SLOTS"
            intent_def = self.config.intents.get_intent(state.current_intent)
            if intent_def:
                nxt_q = await self._advance_slot_collection(state, intent_def, [], decisions_log)
                return f"{base_msg} {nxt_q}"

        total_logged = len(state.created_sr_ids) + len(state.updated_sr_ids)
        if total_logged >= mkt_cfg.max_requests_per_call:
            state.state = "END"
            state.ended = True
            self.tools.publish_event(
                event_type="conversation.ended",
                interaction_id=state.interaction_id,
                market=state.market,
                state="END",
                payload={"sr_count": total_logged, "cap_reached": True},
            )
            return t(
                state.language,
                "closing_multi",
                count=total_logged,
                sr_ids=", ".join(state.created_sr_ids + state.updated_sr_ids),
                sla=mkt_cfg.service_level_text,
            )

        state.current_intent = None
        state.slots = {}
        state.lookups_performed = {}
        state.state = "NEXT_REQUEST"
        self._record_decision(state, "SR_WRITE", "NEXT_REQUEST", "ask_next_request", decisions_log)
        return base_msg

    async def _handle_next_request(
        self,
        state: ConversationState,
        user_text: str,
        clf: ClassificationResult,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        yn = await self.llm.detect_yes_no(user_text, state.language)
        if yn.decision == "NO":
            state.state = "END"
            state.ended = True
            mkt_cfg = self._mkt(state)
            all_srs = state.created_sr_ids + state.updated_sr_ids
            self.tools.publish_event(
                event_type="conversation.ended",
                interaction_id=state.interaction_id,
                market=state.market,
                state="END",
                payload={"sr_count": len(all_srs)},
            )
            if len(all_srs) > 1:
                return t(
                    state.language,
                    "closing_multi",
                    count=len(all_srs),
                    sr_ids=", ".join(all_srs),
                    sla=mkt_cfg.service_level_text,
                ) + " " + t(state.language, "closing_bye")
            return t(state.language, "closing_bye")

        state.state = "CAPTURE_INTENT"
        if clf.intent_id != "UNKNOWN":
            return await self._handle_capture_intent(state, user_text, clf, tool_calls_log, decisions_log)
        return t(state.language, "ask_request")

    async def _handle_unsupported_intent(
        self,
        state: ConversationState,
        user_text: str,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
    ) -> str:
        state.slots = {"raw_request": user_text}
        return await self._trigger_human_path(
            state,
            reason="UNSUPPORTED_INTENT",
            intent_id="REQUEST_HUMAN",
            user_text=user_text,
            tool_calls_log=tool_calls_log,
            decisions_log=decisions_log,
            flag_unsupported=True,
        )

    async def _trigger_human_path(
        self,
        state: ConversationState,
        reason: str,
        intent_id: str,
        user_text: str,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
        flag_unconfirmed: bool = False,
        flag_unsupported: bool = False,
        priority: str = "HIGH",
    ) -> str:
        mkt_cfg = self._mkt(state)
        if state.identification_status in ("PENDING", "PROPOSED", "REJECTED"):
            state.identification_status = "DUMMY"
            state.dummy_captured_details = {"raw_caller_info": user_text, "reason": f"handover_{reason}"}
        if state.readback_status == "PENDING":
            state.readback_status = "BYPASSED_FOR_HUMAN_OR_ABANDON"

        state.handover_reason = reason
        intent_def = self.config.intents.get_intent(intent_id) or self.config.intents.get_intent("REQUEST_HUMAN")
        assert intent_def is not None

        if not state.slots:
            state.slots = {"raw_request": user_text}

        # REQ-HO-02: Always create SR before handover
        s_cat, i_cat, c_cat = self._resolve_categories(intent_def, state.slots)
        await self._create_new_sr(
            state, intent_def, s_cat, i_cat, c_cat, tool_calls_log, decisions_log,
            flag_unconfirmed=flag_unconfirmed,
            flag_unsupported=flag_unsupported,
            handover_reason=reason,
            priority=priority,
        )

        # Re-evaluate service hours at handover time (REQ-SES-03)
        now_dt = self.tools.clock(mkt_cfg.timezone)
        in_hours = is_in_service_hours(now_dt, mkt_cfg, self._holidays(state))
        state.in_service_hours = in_hours
        latest_sr = state.created_sr_ids[-1] if state.created_sr_ids else "OUTBOX"

        if not in_hours:
            # REQ-HO-07: After hours -> no transfer, next working day
            nxt_day = next_working_day(now_dt, mkt_cfg, self._holidays(state))
            state.state = "END"
            state.ended = True
            self.tools.publish_event(
                event_type="conversation.ended",
                interaction_id=state.interaction_id,
                market=state.market,
                state="END",
                payload={"after_hours": True, "next_working_day": nxt_day.isoformat()},
            )
            return t(state.language, "after_hours", sr_id=latest_sr, next_day=nxt_day.isoformat())

        # In-hours handover (REQ-HO-03, REQ-HO-04)
        state.state = "HANDOVER"
        target = mkt_cfg.transfer_targets.get(intent_def.routing_queue) or next(
            iter(mkt_cfg.transfer_targets.values())
        )
        ho_payload = {
            "interaction_id": state.interaction_id,
            "market": state.market,
            "queue_id": target.queue_id,
            "team_name": target.team_name,
            "sr_ids": list(state.created_sr_ids),
            "customer_id": (state.confirmed_customer["sap_customer_number"] if state.confirmed_customer else mkt_cfg.dummy_customer_id),
            "is_dummy_customer": state.identification_status == "DUMMY",
            "intent": intent_def.id,
            "priority": priority,
            "handover_reason": reason,
            "summary": f"[{intent_def.id}] {user_text}",
            "transcript_ref": state.interaction_id,
        }
        self.tools.publish_event(
            event_type="handover.requested",
            interaction_id=state.interaction_id,
            market=state.market,
            state="HANDOVER",
            payload={"queue_id": target.queue_id, "reason": reason},
        )
        res = self.tools.handover(
            payload=ho_payload,
            simulate_failure=state.simulate_transfer_failure,
            failure_probability=state.transfer_failure_probability,
        )
        state.state = "END"
        state.ended = True

        if res.succeeded:
            self.tools.publish_event(
                event_type="handover.succeeded",
                interaction_id=state.interaction_id,
                market=state.market,
                state="END",
                payload={"queue_id": res.queue_id},
            )
            return t(state.language, "handover")

        # REQ-HO-06: Failed transfer -> flag_callback_required=true
        self.tools.publish_event(
            event_type="handover.failed",
            interaction_id=state.interaction_id,
            market=state.market,
            state="END",
            payload={"queue_id": res.queue_id},
        )
        if state.created_sr_ids:
            try:
                await self.tools.sr_update(
                    sr_id=state.created_sr_ids[-1],
                    patch={"flag_callback_required": True},
                )
            except C4CError:
                pass
        return t(state.language, "handover_failed", sr_id=latest_sr)

    async def _handle_abandonment(
        self,
        state: ConversationState,
        tool_calls_log: list[dict[str, Any]],
        decisions_log: list[dict[str, Any]],
        reason: str = "ABANDONED",
    ) -> str:
        # REQ-SR-05: Every conversation produces at least one SR
        if not state.created_sr_ids and not state.updated_sr_ids:
            if state.identification_status in ("PENDING", "PROPOSED", "REJECTED"):
                state.identification_status = "DUMMY"
                state.dummy_captured_details = {"reason": reason}
            state.readback_status = "BYPASSED_FOR_HUMAN_OR_ABANDON"
            intent_def = self.config.intents.get_intent(state.current_intent or "REQUEST_HUMAN")
            assert intent_def is not None
            state.slots = state.slots or {"abandon_reason": reason}
            fb = self.config.c4c_categories.fallback
            await self._create_new_sr(
                state,
                intent_def,
                fb["service_category"],
                fb["incident_category"],
                "CAUSE_ABANDONED",
                tool_calls_log,
                decisions_log,
                handover_reason=reason,
                priority="LOW",
            )
        state.state = "END"
        state.ended = True
        self.tools.publish_event(
            event_type="conversation.abandoned",
            interaction_id=state.interaction_id,
            market=state.market,
            state="END",
            payload={"reason": reason},
        )
        return t(state.language, "closing_bye")

    def _resolve_categories(
        self, intent_def: IntentDefinition, slots: dict[str, Any]
    ) -> tuple[str, str, str]:
        cm = intent_def.category_mapping
        s_cat, i_cat, c_cat = cm.service_category, cm.incident_category, cm.cause_category
        for ref in cm.refinements:
            if slots.get(ref.get("slot")) == ref.get("equals"):
                c_cat = ref.get("cause_category", c_cat)
        if not self.config.c4c_categories.is_valid_triple(s_cat, i_cat, c_cat):
            fb = self.config.c4c_categories.fallback
            return fb["service_category"], fb["incident_category"], fb["cause_category"]
        return s_cat, i_cat, c_cat

    def _build_response(
        self,
        state: ConversationState,
        text: str,
        tool_calls_log: list[dict[str, Any]],
    ) -> TurnResponse:
        return TurnResponse(
            interaction_id=state.interaction_id,
            text=text,
            state=state.state,
            ended=state.ended,
            debug={
                "market": state.market,
                "language": state.language,
                "in_service_hours": state.in_service_hours,
                "identification_status": state.identification_status,
                "confirmed_customer": (
                    state.confirmed_customer["sap_customer_number"] if state.confirmed_customer else None
                ),
                "current_intent": state.current_intent,
                "slots": state.slots,
                "readback_attempts": state.readback_attempts,
                "created_sr_ids": state.created_sr_ids,
                "updated_sr_ids": state.updated_sr_ids,
                "handover_reason": state.handover_reason,
                "tool_calls": tool_calls_log,
            },
        )
