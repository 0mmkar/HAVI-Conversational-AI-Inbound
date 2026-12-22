# Requirements & Acceptance Traceability Matrix

| ID | Implementing Module(s) | Verification / Test / Eval | Status |
|---|---|---|---|
| `REQ-TECH-01` | All modules (100% local SQLite, Ollama/FakeLLM, FastAPI) | Grep for cloud SDK imports (none except unused stubs) | Implemented |
| `REQ-TECH-02` | `backend/adapters/llm.py` (`LLMProvider`, `OllamaProvider`, `FakeLLMProvider`, `AzureOpenAIProvider` stub) | `test_state_machine.py`, `backend/eval/runner.py` | Implemented |
| `REQ-TECH-03` | `backend/repositories/db.py`, `havi_repos.py`, `runtime_repos.py` | `validate_seed.py`, `test_state_machine.py` | Implemented |
| `REQ-TECH-04` | Python 3.13, FastAPI, Pydantic v2, SQLAlchemy 2.x, React + Vite + TS | `pytest`, `npm run build` | Implemented |
| `REQ-TECH-05` | `Makefile`, `scripts/havi.ps1` | Tested on Windows PowerShell | Implemented |
| `REQ-TECH-06` | `.env.example`, `backend/config/models.py` (`Settings`) | `test_config_and_pii.py` | Implemented |
| `REQ-TECH-07` | `backend/adapters/c4c.py` (`C4CAdapter`, `MockC4CAdapter`, `RealC4CAdapter` Boomi stub) | `test_mock_c4c.py`, `test_state_machine.py` | Implemented |
| `REQ-TECH-08` | `backend/adapters/logging_setup.py` | `PIIMaskingJSONFormatter` | Implemented |
| `REQ-ARCH-01` | `backend/agent/orchestrator.py`, `backend/agent/tools.py` | `test_no_sr_before_confirmation_and_no_write_tools` | Implemented |
| `REQ-ARCH-02` | `mock_c4c/app.py`, `mock_c4c/models.py` | `test_mock_c4c.py` | Implemented |
| `REQ-ARCH-03` | `backend/adapters/channel.py` (`ChannelAdapter`, `TextChannelAdapter`, `VoiceChannelAdapter` stub) | `backend/api/main.py` | Implemented |
| `REQ-ARCH-04` | `backend/agent/tools.py` (`AgentToolBox`) | `test_state_machine.py` | Implemented |
| `REQ-ARCH-05` | `/backend`, `/mock_c4c`, `/frontend`, `/docs` | Repo layout | Implemented |
| `REQ-DATA-01` | `backend/seed/generate_all.py`, `config/seed.yaml`, `config/vocab.yaml` | `backend/seed/validate_seed.py` | Implemented |
| `REQ-DATA-02` | `backend/seed/generate_all.py` (150/mkt + edge cases) | `validate_seed.py` | Implemented |
| `REQ-DATA-03` | `backend/seed/generate_all.py`, `backend/repositories/havi_repos.py` | `test_after_hours_and_holiday_next_working_day` | Implemented |
| `REQ-DATA-04` | `backend/seed/generate_all.py`, `AssortmentRepo` | `validate_seed.py` | Implemented |
| `REQ-DATA-05` | `backend/seed/generate_all.py`, `OrderRepo` | `validate_seed.py` | Implemented |
| `REQ-DATA-06` | `mock_c4c/seed.py` | `test_mock_c4c.py` | Implemented |
| `REQ-DATA-07` | `backend/config/c4c_categories.yaml` (provisional, localized) | `test_config_and_pii.py` | Implemented |
| `REQ-DATA-08` | `backend/seed/validate_seed.py` | Executed on `make seed` | Implemented |
| `REQ-C4C-01` | `mock_c4c/app.py` | `test_mock_c4c.py` | Implemented |
| `REQ-C4C-02` | `mock_c4c/models.py`, `mock_c4c/schemas.py` | `test_mock_c4c.py` | Implemented |
| `REQ-C4C-03` | `mock_c4c/app.py` (`/_admin/faults`) | `test_mock_c4c.py` | Implemented |
| `REQ-C4C-04` | `mock_c4c/app.py` (`/ui`) | `mock_c4c/app.py` | Implemented |
| `REQ-C4C-05` | `backend/config/models.py`, `backend/agent/orchestrator.py` | `test_duplicate_fallback_when_sr_update_disabled` | Implemented |
| `REQ-SES-01` | `backend/api/main.py`, `frontend/src/components/ChatSimulator.tsx` | `eval/runner.py` | Implemented |
| `REQ-SES-02` | `backend/agent/orchestrator.py` (`interaction_id`) | `test_state_machine.py` | Implemented |
| `REQ-SES-03` | `backend/adapters/clock.py`, `backend/agent/orchestrator.py` | `test_after_hours_and_holiday_next_working_day` | Implemented |
| `REQ-GRT-01` | `backend/agent/orchestrator.py` (`start_session`) | `test_no_disclosure_before_identification` | Implemented |
| `REQ-GRT-02` | `backend/config/markets/*.yaml` (`opening_notice`) | `test_config_and_pii.py` | Implemented |
| `REQ-ID-01`..`11` | `backend/agent/orchestrator.py` (`_begin_identification`, `_handle_identify`, `_enter_dummy_fallback`) | `test_no_disclosure_before_identification`, eval `11_dummy_fallback`, `12_inactive_customer` | Implemented |
| `REQ-INT-01`..`05` | `backend/adapters/llm.py`, `backend/agent/orchestrator.py` | `test_state_machine.py`, eval `01`..`15`, `25` | Implemented |
| `REQ-RB-01`..`05` | `backend/agent/orchestrator.py`, `backend/adapters/llm.py` | `test_multilingual_yes_no`, `test_readback_max_triggers_unconfirmed_sr_and_handover` | Implemented |
| `REQ-DUP-01`..`06` | `backend/adapters/c4c.py`, `backend/agent/orchestrator.py` | `test_duplicate_found_updates_existing_sr`, `test_duplicate_fallback_when_sr_update_disabled` | Implemented |
| `REQ-SR-01`..`07` | `backend/agent/orchestrator.py`, `backend/agent/reconciler.py` | `test_sr_created_on_abandoned_conversation`, `test_no_sr_before_confirmation_and_no_write_tools` | Implemented |
| `REQ-HO-01`..`08` | `backend/agent/orchestrator.py`, `backend/adapters/handover.py`, `backend/config/models.py` | `test_loop_prevention_rejects_self_transfer_target`, eval `16`..`21` | Implemented |
| `REQ-URG-01` | `backend/config/intents.yaml`, `backend/agent/orchestrator.py` | Eval `19_urgent_handover` | Implemented |
| `REQ-SENS-01`..`02` | `backend/config/intents.yaml`, `backend/agent/orchestrator.py` | Eval `17_food_safety_handover`, `18_complaint_handover` | Implemented |
| `REQ-INFO-01`..`04` | `backend/agent/orchestrator.py` (`_handle_info_intent`), `config/faq/*.yaml` | Eval `07`, `08`, `10`, `26` | Implemented |
| `REQ-CLS-01`..`02` | `backend/agent/orchestrator.py`, `backend/agent/i18n.py` | Eval `15_multi_request` | Implemented |
| `REQ-CC-01`..`04` | `backend/agent/orchestrator.py`, `backend/adapters/llm.py` | Eval `22`, `23`, `24`, `27` | Implemented |
| `REQ-CAT-01` | `backend/config/intents.yaml`, `backend/config/models.py` | `test_config_and_pii.py` | Implemented |
| `REQ-MKT-01`..`04` | `backend/config/markets/*.yaml`, `docs/PLUG_IN_GUIDE.md` | `test_all_six_markets_load_and_validate` | Implemented |
| `REQ-TRN-01`..`02` | `backend/repositories/runtime_repos.py`, `backend/agent/purge_cli.py` | `backend/api/main.py` | Implemented |
| `REQ-EVT-01`..`03` | `backend/adapters/events.py`, `backend/agent/orchestrator.py` | `backend/api/dashboard.py` | Implemented |
| `REQ-DSH-01`..`02` | `backend/api/dashboard.py`, `frontend/src/components/BackOffice.tsx` | `frontend` build | Implemented |
| `REQ-PII-01`..`05` | `backend/adapters/pii.py`, `docs/PII.md` | `test_pii_redaction_all_six_languages` | Implemented |
| `REQ-SEC-01`..`03` | `backend/api/auth.py`, `backend/agent/tools.py`, `backend/repositories/db.py` | `test_no_sr_before_confirmation_and_no_write_tools` | Implemented |
| `REQ-UI-01`..`03` | `frontend/src/components/ChatSimulator.tsx`, `BackOffice.tsx`, `App.tsx` | `npm run build` | Implemented |
| `REQ-EVAL-01`..`04` | `backend/eval/generate_golden.py`, `backend/eval/runner.py` | `backend/eval/reports/latest.html` | Implemented |
| `AC-01`..`08` | `backend/eval/runner.py` | `backend/eval/reports/latest.json` | Verified in Eval |
| `REQ-TEST-01`..`04` | `backend/tests/*`, `mock_c4c/tests/*` | `pytest --cov=backend/agent --cov=backend/adapters` | Verified in Pytest |
