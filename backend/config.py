"""Central settings, read once from the environment (and `.env`).

Every tunable value lives here so the rest of the code never calls
`os.getenv` directly. See `.env.example` for the full list.
"""

from __future__ import annotations

import datetime as _dt
import os
from dataclasses import dataclass, field
from functools import lru_cache

from dotenv import load_dotenv

load_dotenv()


def _get_int(name: str, default: int) -> int:
    raw = os.getenv(name)
    try:
        return int(raw) if raw not in (None, "") else default
    except ValueError:
        return default


def _get_list(name: str, default: list[str]) -> list[str]:
    raw = os.getenv(name)
    if raw is None or raw.strip() == "":
        return default
    return [item.strip() for item in raw.split(",") if item.strip()]


def _get_date(name: str, default: _dt.date) -> _dt.date:
    raw = os.getenv(name)
    if not raw:
        return default
    try:
        return _dt.date.fromisoformat(raw.strip())
    except ValueError:
        return default


@dataclass(frozen=True)
class Settings:
    """Runtime settings. Build with `get_settings()`."""

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"
    llm_timeout_seconds: int = 15
    # Origins allowed by CORS. The Vite dev server is allowed by default.
    cors_origins: list[str] = field(
        default_factory=lambda: ["http://localhost:5173", "http://127.0.0.1:5173"]
    )
    # When set, every endpoint except /health and / needs
    # `Authorization: Bearer <API_TOKEN>`. Empty means demo mode (no auth).
    api_token: str = ""
    max_message_chars: int = 2000
    max_audio_bytes: int = 10 * 1024 * 1024
    audit_max_entries: int = 1000
    # The sample data is dated late Nov 2026. "Today" is pinned to that
    # date so that "today's meetings" works in the demo. Set DEMO_TODAY
    # to an empty value in production to use the real date.
    demo_today: _dt.date | None = _dt.date(2026, 11, 25)

    @property
    def today(self) -> _dt.date:
        return self.demo_today or _dt.date.today()


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    demo_raw = os.getenv("DEMO_TODAY")
    if demo_raw is not None and demo_raw.strip() == "":
        demo_today = None
    else:
        demo_today = _get_date("DEMO_TODAY", _dt.date(2026, 11, 25))
    return Settings(
        gemini_api_key=os.getenv("GEMINI_API_KEY", "").strip(),
        gemini_model=os.getenv("GEMINI_MODEL", "gemini-2.5-flash").strip(),
        llm_timeout_seconds=_get_int("LLM_TIMEOUT_SECONDS", 15),
        cors_origins=_get_list("CORS_ORIGINS", ["http://localhost:5173", "http://127.0.0.1:5173"]),
        api_token=os.getenv("API_TOKEN", "").strip(),
        max_message_chars=_get_int("MAX_MESSAGE_CHARS", 2000),
        max_audio_bytes=_get_int("MAX_AUDIO_BYTES", 10 * 1024 * 1024),
        audit_max_entries=_get_int("AUDIT_MAX_ENTRIES", 1000),
        demo_today=demo_today,
    )
