# Plug-In Guide (`REQ-MKT-04`, Section 15)

Every external integration is behind an abstract interface so production systems can be plugged in without changing orchestrator business logic.

## 1. Mock C4C → Real SAP C4C via Boomi
- **Interface:** `C4CAdapter` in `backend/adapters/c4c.py`
- **Stub:** `RealC4CAdapter` (raises `NotImplementedError`; must target HAVI's Boomi API, never C4C directly, per `REQ-TECH-07`)
- **Config keys:** `MOCK_C4C_URL` in `.env` (replace with Boomi base URL + auth credentials in `.env`)

## 2. Local SQLite → HAVI Production Databases (e.g. Azure SQL)
- **Interfaces:** `CustomerRepo`, `RoutePlanRepo`, `AssortmentRepo`, `OrderRepo` in `backend/repositories/havi_repos.py`
- **Config keys:** `HAVI_DB_PATH` in `.env` / SQLAlchemy connection string in `backend/repositories/db.py`

## 3. Ollama → Azure OpenAI
- **Interface:** `LLMProvider` in `backend/adapters/llm.py`
- **Stub:** `AzureOpenAIProvider`
- **Config keys:** `LLM_PROVIDER` in `.env` (add `"azure_openai"` branch in `_build_llm()` in `backend/api/main.py` + Azure endpoint/deployment env vars)

## 4. Local Events Table → Azure Event Grid / Log Analytics
- **Interface:** `EventPublisher` in `backend/adapters/events.py`
- **Stub:** `CloudEventPublisherStub`
- **Wiring:** Swap `LocalEventPublisher` in `backend/api/main.py`

## 5. Text Channel → Voice Channel (STT / TTS)
- **Interface:** `ChannelAdapter` (`receive_user_turn()`, `send_agent_turn()`) in `backend/adapters/channel.py`
- **Stub:** `VoiceChannelAdapter`
- **Config keys:** `audio_recording_enabled` in `config/markets/<CODE>.yaml`

## 6. Provisional Intents & Categories → Official HAVI Catalogues
- **Files:** `backend/config/intents.yaml` and `backend/config/c4c_categories.yaml`
- **Action:** Replace YAML entries only; zero code changes required.

## 7. Adding a 7th Market (e.g. `FR`)
1. Create `backend/config/markets/FR.yaml` (set `market_code: "FR"`, `language: "fr"`, `ai_inbound_number`, `transfer_targets`, `opening_notice`, `dummy_customer_id`).
2. Create `backend/config/holidays/FR.yaml` and `backend/config/faq/FR.yaml`.
3. Add `"FR"` to `backend/config/seed.yaml` and `vocab.yaml`, then run `make seed`.
4. Add `"fr"` response templates to `backend/agent/i18n.py`.
