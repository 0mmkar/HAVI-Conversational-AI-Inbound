"""Database engine and session factories (REQ-TECH-03, REQ-SEC-03)."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker

from backend.config.loader import get_settings
from backend.repositories.havi_models import HaviBase
from backend.repositories.runtime_models import RuntimeBase


def _ensure_parent(db_path: str) -> Path:
    p = Path(db_path).resolve()
    p.parent.mkdir(parents=True, exist_ok=True)
    return p


def create_havi_rw_engine(db_path: str | None = None) -> Engine:
    """Read-write engine used ONLY by seed scripts."""
    p = _ensure_parent(db_path or get_settings().havi_db_path)
    engine = create_engine(f"sqlite:///{p.as_posix()}", future=True)
    HaviBase.metadata.create_all(engine)
    return engine


def create_havi_ro_engine(db_path: str | None = None) -> Engine:
    """REQ-SEC-03: Read-only SQLite engine for HAVI data from the agent process."""
    p = _ensure_parent(db_path or get_settings().havi_db_path)
    uri = f"file:{p.as_posix()}?mode=ro"
    engine = create_engine(
        "sqlite://",
        creator=lambda: sqlite3.connect(uri, uri=True, check_same_thread=False),
        future=True,
    )

    @event.listens_for(engine, "connect")
    def _set_query_only(dbapi_conn, _conn_record):
        dbapi_conn.execute("PRAGMA query_only = ON;")

    return engine


def create_runtime_engine(db_path: str | None = None) -> Engine:
    p = _ensure_parent(db_path or get_settings().runtime_db_path)
    engine = create_engine(
        f"sqlite:///{p.as_posix()}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    RuntimeBase.metadata.create_all(engine)
    return engine


def get_runtime_session_factory(db_path: str | None = None) -> sessionmaker[Session]:
    engine = create_runtime_engine(db_path)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def get_havi_ro_session_factory(db_path: str | None = None) -> sessionmaker[Session]:
    engine = create_havi_ro_engine(db_path)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)
