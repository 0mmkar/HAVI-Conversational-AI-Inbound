"""Structured JSON logging to local files with PII masking (REQ-TECH-08)."""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from backend.adapters.pii import PIIRedactor
from backend.config.loader import get_settings


class PIIMaskingJSONFormatter(logging.Formatter):
    def __init__(self, redactor: PIIRedactor) -> None:
        super().__init__()
        self.redactor = redactor

    def format(self, record: logging.LogRecord) -> str:
        payload: dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": self.redactor.redact_text(record.getMessage()),
        }
        interaction_id = getattr(record, "interaction_id", None)
        if interaction_id:
            payload["interaction_id"] = interaction_id
        extra_data = getattr(record, "extra_data", None)
        if extra_data is not None:
            payload["data"] = self.redactor.redact_dict(extra_data)
        return json.dumps(payload, ensure_ascii=False)


def configure_logging(redactor: PIIRedactor | None = None) -> logging.Logger:
    settings = get_settings()
    log_dir = Path(settings.log_dir)
    log_dir.mkdir(parents=True, exist_ok=True)

    logger = logging.getLogger("havi_agent")
    logger.setLevel(getattr(logging, settings.log_level.upper(), logging.INFO))
    logger.handlers.clear()

    formatter = PIIMaskingJSONFormatter(redactor or PIIRedactor())
    file_handler = logging.FileHandler(log_dir / "agent.jsonl", encoding="utf-8")
    file_handler.setFormatter(formatter)
    logger.addHandler(file_handler)
    return logger
