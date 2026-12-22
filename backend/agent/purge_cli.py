"""Transcript retention purge job (REQ-TRN-02)."""

from __future__ import annotations

from backend.adapters.logging_setup import configure_logging
from backend.adapters.pii import PIIRedactor
from backend.config.loader import get_config_bundle
from backend.repositories.db import get_runtime_session_factory
from backend.repositories.runtime_repos import TranscriptStore


def run_retention_purge() -> dict[str, int]:
    bundle = get_config_bundle()
    sf = get_runtime_session_factory()
    store = TranscriptStore(sf)
    logger = configure_logging(PIIRedactor())

    purged: dict[str, int] = {}
    for code, mkt in bundle.markets.items():
        count = store.purge_older_than(code, mkt.retention_days_transcripts)
        purged[code] = count
        logger.info(
            "Retention purge completed",
            extra={"extra_data": {"market": code, "retention_days": mkt.retention_days_transcripts, "purged_turns": count}},
        )
    return purged


if __name__ == "__main__":
    res = run_retention_purge()
    print(f"Retention purge results: {res}")
