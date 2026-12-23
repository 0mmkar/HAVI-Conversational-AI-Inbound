"""Pydantic v2 configuration schemas and startup validation (REQ-MKT-03, REQ-HO-05)."""

from __future__ import annotations

from typing import Any, Literal
from pydantic import BaseModel, Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Runtime environment settings loaded from .env (REQ-TECH-06)."""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "local"
    log_level: str = "INFO"
    log_dir: str = "./logs"

    llm_provider: Literal["ollama", "fake", "gcp_vertex"] = "ollama"
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "qwen2.5:7b-instruct"
    ollama_timeout_seconds: int = 60

    gcp_project_id: str = "pvr-usecase"
    gcp_location: str = "global"
    gcp_model: str = "gemini-3.5-flash-lite"

    havi_db_path: str = "./data/havi_data.db"
    c4c_db_path: str = "./data/c4c_mock.db"
    runtime_db_path: str = "./data/agent_runtime.db"

    mock_c4c_url: str = "http://127.0.0.1:8001"
    mock_c4c_port: int = 8001
    c4c_mode: Literal["mock", "odata"] = "mock"

    backend_port: int = 8000
    frontend_port: int = 5173

    features_sr_update_enabled: bool = True
    auth_secret: str = "local-dev-secret-change-in-prod"
    config_dir: str = "./backend/config"


class ServiceHourWindow(BaseModel):
    open: str = Field(..., pattern=r"^\d{2}:\d{2}$")
    close: str = Field(..., pattern=r"^\d{2}:\d{2}$")


class TransferTarget(BaseModel):
    queue_id: str
    team_name: str
    phone_number: str


class IdentificationConfig(BaseModel):
    max_attempts: int = 2
    allowed_identifiers: list[str] = Field(default_factory=lambda: ["sap_customer_number", "alias", "address"])


class SentimentThresholdConfig(BaseModel):
    consecutive_negative_turns: int = 2
    strong_negative_score: float = -0.8


class MarketConfig(BaseModel):
    """Per-market configuration (REQ-MKT-01, REQ-MKT-02)."""

    market_code: str = Field(..., min_length=2, max_length=2)
    language: str = Field(..., min_length=2, max_length=2)
    timezone: str
    service_hours: dict[str, ServiceHourWindow | None]
    holidays_file: str
    ai_inbound_number: str
    transfer_targets: dict[str, TransferTarget]
    enabled_intents: list[str]
    opening_notice: str
    read_sr_number: bool = True
    identification: IdentificationConfig = Field(default_factory=IdentificationConfig)
    readback_max: int = 2
    duplicate_window_days: int = 3
    max_requests_per_call: int = 5
    sentiment_threshold: SentimentThresholdConfig = Field(default_factory=SentimentThresholdConfig)
    inactivity_timeout_minutes: int = 5
    dummy_customer_id: str
    retention_days_transcripts: int = 90
    audio_recording_enabled: bool = False
    service_level_text: str
    allow_language_switch: bool = False

    @model_validator(mode="after")
    def check_transfer_target_not_self(self) -> "MarketConfig":
        """REQ-HO-05: Reject any transfer target whose phone equals ai_inbound_number (loop prevention)."""
        ai_num = self.ai_inbound_number.strip()
        for queue_key, target in self.transfer_targets.items():
            if target.phone_number.strip() == ai_num:
                raise ValueError(
                    f"Loop prevention (REQ-HO-05): transfer_targets['{queue_key}'].phone_number "
                    f"({target.phone_number}) must not equal ai_inbound_number ({ai_num}) "
                    f"for market {self.market_code}."
                )
        return self


class SlotDefinition(BaseModel):
    name: str
    type: Literal["string", "date", "items", "enum", "boolean"] = "string"
    clarification_question: dict[str, str]
    validation_source: Literal["assortment", "route_plan", "sales_orders", "none"] = "none"
    allow_unlisted_if_confirmed: bool = True
    enum_values: list[str] = Field(default_factory=list)


class CategoryMapping(BaseModel):
    service_category: str
    incident_category: str
    cause_category: str
    refinements: list[dict[str, Any]] = Field(default_factory=list)


class UrgencyRule(BaseModel):
    keywords: dict[str, list[str]] = Field(default_factory=dict)
    hours_before_opening_threshold: int | None = None
    priority: Literal["LOW", "NORMAL", "HIGH", "URGENT"] = "URGENT"
    triggers_handover: bool = True


class IntentDefinition(BaseModel):
    """Data-driven intent specification (REQ-CAT-01)."""

    id: str
    display_name: dict[str, str]
    description: str
    example_utterances: dict[str, list[str]] = Field(default_factory=dict)
    handling_type: Literal["CAPTURE", "INFO", "ROUTE", "HUMAN"]
    required_slots: list[SlotDefinition] = Field(default_factory=list)
    order_lookup_approved: bool = False
    category_mapping: CategoryMapping
    routing_queue: str
    urgency_rules: UrgencyRule | None = None
    sensitivity: bool = False
    enabled_markets: list[str] = Field(default_factory=list)


class IntentsCatalogue(BaseModel):
    provisional: bool = True
    intents: list[IntentDefinition]
    negative_examples: list[str] = Field(default_factory=list)

    def get_intent(self, intent_id: str) -> IntentDefinition | None:
        for item in self.intents:
            if item.id == intent_id:
                return item
        return None


class C4CCategoryNode(BaseModel):
    code: str
    display_name: dict[str, str]


class C4CCategoriesConfig(BaseModel):
    provisional: bool = True
    fallback: dict[str, str]
    service_categories: list[C4CCategoryNode]
    incident_categories: list[C4CCategoryNode]
    cause_categories: list[C4CCategoryNode]

    def is_valid_triple(self, service: str, incident: str, cause: str) -> bool:
        s_codes = {c.code for c in self.service_categories}
        i_codes = {c.code for c in self.incident_categories}
        c_codes = {c.code for c in self.cause_categories}
        return service in s_codes and incident in i_codes and cause in c_codes


class HolidayEntry(BaseModel):
    date: str  # YYYY-MM-DD
    name: str


class MarketHolidaysConfig(BaseModel):
    market_code: str
    holidays: list[HolidayEntry] = Field(default_factory=list)


class FAQEntry(BaseModel):
    id: str
    question_patterns: list[str]
    answer: str
    example_only: bool = False


class FAQConfig(BaseModel):
    market_code: str
    entries: list[FAQEntry] = Field(default_factory=list)


class SeedConfig(BaseModel):
    random_seed: int = 42
    customers_per_market: int = 150
    products_count: int = 60
    orders_per_customer_past: int = 4
    orders_per_customer_future: int = 2
    initial_srs_per_market: int = 25
    markets: list[str] = Field(default_factory=lambda: ["DE", "IT", "PL", "NL", "ES", "SE"])
