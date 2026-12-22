# Assumptions & Provisional Defaults (`TBC`)

| Area | Current Default / Status | Notes & Owner |
|---|---|---|
| Intent Catalogue (`config/intents.yaml`) | **PROVISIONAL** (16 intents) | Official HAVI intent list (9 Oct) and August template flows not yet supplied; config-driven so replacement requires zero code changes. |
| C4C Category Catalogue (`config/c4c_categories.yaml`) | **PROVISIONAL** | Official SAP C4C service/incident/cause hierarchy not yet supplied. Fallback: `CS_GENERAL / INC_UNCLASSIFIED / CAUSE_REVIEW_REQUIRED`. |
| Duplicate Look-back Window | `3` days (`duplicate_window_days: 3`) | **TBC** per market in `config/markets/<CODE>.yaml`. |
| Read-back Maximum | `2` attempts (`readback_max: 2`) | Configurable per market. |
| Request Cap per Call | `5` requests (`max_requests_per_call: 5`) | **TBC** by client; configurable per market. |
| Transcript Retention | `90` days (`retention_days_transcripts: 90`) | **TBC** by Legal / DPO per market. |
| FAQ Content (`config/faq/<CODE>.yaml`) | Empty by default (1 `example_only: true` entry) | Treated as unsupported intent until approved FAQ entries are added. |
| Order Lookup (`ORDER_STATUS_INFO`) | `order_lookup_approved: false`, disabled in `enabled_markets` | **TBC** pending client approval to expose ERP sales order details. |
| `EXISTING_REQUEST_STATUS` | **TBC** | Reads open SRs via `sr_query` (number, date, status only). |
| `ORDER_CANCELLATION` | **TBC** | Capture-only SR; agent never cancels orders in ERP. |
| Urgency Rules | **PROVISIONAL** | Keyword + opening-hours threshold rules in `config/intents.yaml`. |
| Local LLM Choice | Ollama `qwen2.5:7b-instruct` (default) + `FakeLLMProvider` | Replaceable via `LLMProvider` interface (`LLM_PROVIDER` in `.env`). |
| Boomi Middleware | Out of scope in Phase 1 | `RealC4CAdapter` stub documents that production traffic must route through Boomi, not C4C directly. |
| Audio Recording | `audio_recording_enabled: false` | Present in market config as inert switch for future voice phase. |
