"""Overridable Clock adapter + service-hours & holiday calendar logic (REQ-SES-03, REQ-HO-07)."""

from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from backend.config.models import MarketConfig, MarketHolidaysConfig

WEEKDAY_KEYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]


class Clock(ABC):
    @abstractmethod
    def now(self, tz_name: str = "UTC") -> datetime:
        """Return timezone-aware current datetime."""


class SystemClock(Clock):
    def now(self, tz_name: str = "UTC") -> datetime:
        return datetime.now(ZoneInfo(tz_name))


class SimulatedClock(Clock):
    """Overridable clock for testing and Call Simulator date/time overrides (REQ-SES-01)."""

    def __init__(self, fixed_iso: str | datetime | None = None) -> None:
        if fixed_iso is None:
            self._fixed: datetime | None = None
        elif isinstance(fixed_iso, datetime):
            self._fixed = fixed_iso if fixed_iso.tzinfo else fixed_iso.replace(tzinfo=timezone.utc)
        else:
            dt = datetime.fromisoformat(fixed_iso.replace("Z", "+00:00"))
            self._fixed = dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)

    def now(self, tz_name: str = "UTC") -> datetime:
        tz = ZoneInfo(tz_name)
        if self._fixed is None:
            return datetime.now(tz)
        return self._fixed.astimezone(tz)


def is_in_service_hours(
    dt: datetime,
    market: MarketConfig,
    holidays: MarketHolidaysConfig,
) -> bool:
    """Return True if dt falls within market service_hours and is not a market holiday."""
    local_dt = dt.astimezone(ZoneInfo(market.timezone))
    date_str = local_dt.date().isoformat()
    holiday_dates = {h.date for h in holidays.holidays}
    if date_str in holiday_dates:
        return False

    day_key = WEEKDAY_KEYS[local_dt.weekday()]
    window = market.service_hours.get(day_key)
    if window is None:
        return False

    open_h, open_m = map(int, window.open.split(":"))
    close_h, close_m = map(int, window.close.split(":"))
    open_t = time(open_h, open_m)
    close_t = time(close_h, close_m)
    current_t = local_dt.time().replace(tzinfo=None)
    return open_t <= current_t < close_t


def next_working_day(
    dt: datetime,
    market: MarketConfig,
    holidays: MarketHolidaysConfig,
) -> date:
    """Compute the next working day (skipping closed weekdays and market holidays, REQ-HO-07)."""
    local_date = dt.astimezone(ZoneInfo(market.timezone)).date()
    holiday_dates = {h.date for h in holidays.holidays}
    for offset in range(1, 30):
        candidate = local_date + timedelta(days=offset)
        day_key = WEEKDAY_KEYS[candidate.weekday()]
        if candidate.isoformat() not in holiday_dates and market.service_hours.get(day_key) is not None:
            return candidate
    return local_date + timedelta(days=1)
