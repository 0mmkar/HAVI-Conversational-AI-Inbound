"""Simple local RBAC for the Back-office UI (REQ-SEC-01)."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
from typing import Literal
from fastapi import Depends, Header, HTTPException
from pydantic import BaseModel

from backend.config.loader import get_settings


class DemoUser(BaseModel):
    username: str
    role: Literal["cs_agent", "analyst", "admin"]
    market: str | None = None  # cs_agent is scoped to own market


# Seeded demo users (passwords documented in docs/README.md)
DEMO_USERS: dict[str, tuple[str, DemoUser]] = {
    "cs_de": ("havi-cs-de", DemoUser(username="cs_de", role="cs_agent", market="DE")),
    "cs_it": ("havi-cs-it", DemoUser(username="cs_it", role="cs_agent", market="IT")),
    "cs_pl": ("havi-cs-pl", DemoUser(username="cs_pl", role="cs_agent", market="PL")),
    "cs_nl": ("havi-cs-nl", DemoUser(username="cs_nl", role="cs_agent", market="NL")),
    "cs_es": ("havi-cs-es", DemoUser(username="cs_es", role="cs_agent", market="ES")),
    "cs_se": ("havi-cs-se", DemoUser(username="cs_se", role="cs_agent", market="SE")),
    "cs_uk": ("havi-cs-uk", DemoUser(username="cs_uk", role="cs_agent", market="UK")),
    "analyst": ("havi-analyst", DemoUser(username="analyst", role="analyst", market=None)),
    "admin": ("havi-admin", DemoUser(username="admin", role="admin", market=None)),
}


def _sign_token(user: DemoUser) -> str:
    secret = get_settings().auth_secret.encode("utf-8")
    body = base64.urlsafe_b64encode(user.model_dump_json().encode("utf-8")).decode("ascii")
    sig = hmac.new(secret, body.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{body}.{sig}"


def verify_token(token: str) -> DemoUser:
    try:
        body, sig = token.split(".", 1)
        secret = get_settings().auth_secret.encode("utf-8")
        expected = hmac.new(secret, body.encode("ascii"), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(sig, expected):
            raise ValueError("Invalid signature")
        raw = base64.urlsafe_b64decode(body.encode("ascii")).decode("utf-8")
        return DemoUser.model_validate_json(raw)
    except Exception as exc:
        raise HTTPException(status_code=401, detail="Invalid or expired token") from exc


def authenticate_user(username: str, password: str) -> tuple[str, DemoUser]:
    entry = DEMO_USERS.get(username)
    if not entry or entry[0] != password:
        raise HTTPException(status_code=401, detail="Invalid credentials")
    user = entry[1]
    return _sign_token(user), user


def get_current_user(authorization: str | None = Header(default=None)) -> DemoUser:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing Bearer token")
    return verify_token(authorization.split(" ", 1)[1])


def require_roles(*roles: str):
    def _dep(user: DemoUser = Depends(get_current_user)) -> DemoUser:
        if user.role not in roles:
            raise HTTPException(status_code=403, detail=f"Role '{user.role}' not authorized")
        return user

    return _dep
