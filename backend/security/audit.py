"""Audit log.

Records what the agent read, decided, and what the user approved or
rejected. Kept in memory (bounded) for this starter version.

Privacy: free text from the user is redacted before it is written.
Long digit runs (Aadhaar, phone, account and card numbers) are
masked, and the text is truncated, so the log never holds private
data in full.
"""

from __future__ import annotations

import datetime as dt
import itertools
import re
import threading
from collections import deque
from typing import Any

from backend.config import get_settings

_LOCK = threading.Lock()
_IDS = itertools.count(1)
AUDIT_LOG: deque[dict[str, Any]] = deque(maxlen=get_settings().audit_max_entries)

# 8 or more digits, optionally split by spaces or dashes (e.g. "1234 5678 9012").
_LONG_NUMBER = re.compile(r"\d(?:[ -]?\d){7,}")
_EMAIL = re.compile(r"[\w.+-]+@[\w-]+\.[\w.-]+")


def redact(text: str, max_chars: int = 120) -> str:
    """Mask long numbers and e-mail addresses, then truncate."""
    text = _LONG_NUMBER.sub(lambda m: "#" * 4 + m.group(0)[-4:], text)
    text = _EMAIL.sub("[email]", text)
    text = " ".join(text.split())
    if len(text) > max_chars:
        text = text[: max_chars - 1] + "…"
    return text


def add_audit_entry(event: str, detail: str, actor: str = "agent", **extra: Any) -> dict[str, Any]:
    """Add one entry to the audit log and return it.

    `actor` is who caused the event: "user", "agent" or "system".
    Extra keyword arguments (for example approval_id) are stored as-is,
    so only pass non-sensitive identifiers.
    """
    entry = {
        "id": next(_IDS),
        "time": dt.datetime.now(dt.UTC).isoformat(timespec="seconds"),
        "event": event,
        "actor": actor,
        "detail": detail,
        **extra,
    }
    with _LOCK:
        AUDIT_LOG.append(entry)
    return entry


def get_audit_log(limit: int | None = None, newest_first: bool = False) -> list[dict[str, Any]]:
    """Return the audit log (oldest first unless `newest_first`)."""
    with _LOCK:
        entries = list(AUDIT_LOG)
    if newest_first:
        entries.reverse()
    if limit is not None:
        entries = entries[:limit] if newest_first else entries[-limit:]
    return entries


def clear_audit_log() -> None:
    """Empty the log. Only used by the tests."""
    with _LOCK:
        AUDIT_LOG.clear()
