"""Calendar agent node: meetings, appointments, clashes, and booking.

Reading is free. Booking is never done here: the agent prepares the
new event, checks it for clashes and creates a pending approval. The
event is added only when the user approves it.
"""

from __future__ import annotations

import datetime as dt
import re
from typing import Any

from backend.agents.actions import prepare_event
from backend.agents.intents import contains_any, day_filter, normalise
from backend.agents.tools import check_calendar, format_date
from backend.config import get_settings

BOOK_WORDS = ["book", "schedule a", "schedule an", "add a", "add an", "set up", "fix a", "fix an"]
_TIME = re.compile(r"\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b|\b(\d{1,2}):(\d{2})\b", re.IGNORECASE)
_ISO_DATE = re.compile(r"\b(\d{4}-\d{2}-\d{2})\b")
_DAY_MONTH = re.compile(
    r"\b(\d{1,2})\s*(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b", re.IGNORECASE
)
_WITH = re.compile(
    r"\bwith (?:the |my )?([a-z][a-z ]{1,30}?)(?= at\b| on\b| today\b| tomorrow\b|[.,!?]|$)", re.IGNORECASE
)


def is_booking_request(text: str) -> bool:
    return contains_any(normalise(text), BOOK_WORDS)


def parse_time(text: str) -> str | None:
    match = _TIME.search(text)
    if not match:
        return None
    if match.group(3):  # 3pm / 10:30 am
        hour, minute = int(match.group(1)), int(match.group(2) or 0)
        hour = hour % 12 + (12 if match.group(3).lower() == "pm" else 0)
    else:  # 15:00
        hour, minute = int(match.group(4)), int(match.group(5))
    if hour > 23 or minute > 59:
        return None
    return f"{hour:02d}:{minute:02d}"


def parse_date(text: str) -> str | None:
    today = get_settings().today
    day = day_filter(text)
    if day:
        return (today + dt.timedelta(days=0 if day == "today" else 1)).isoformat()
    if match := _ISO_DATE.search(text):
        return match.group(1)
    if match := _DAY_MONTH.search(text):
        try:
            parsed = dt.datetime.strptime(
                f"{match.group(1)} {match.group(2)[:3].title()} {today.year}", "%d %b %Y"
            ).date()
        except ValueError:
            return None
        if parsed < today:
            parsed = parsed.replace(year=today.year + 1)
        return parsed.isoformat()
    return None


def _prepare_booking(message: str, state: dict[str, Any]) -> dict[str, Any]:
    time, date = parse_time(message), parse_date(message)
    missing = [name for name, value in (("day", date), ("time", time)) if not value]
    if missing:
        return {
            "calendar_info": (
                f"To book this I need the {' and the '.join(missing)}. "
                "For example: book a call with the accountant tomorrow at 3 pm."
            )
        }
    who = _WITH.search(message)
    title = f"Meeting with {who.group(1).strip()}" if who else "Appointment"
    approval, clashes = prepare_event(title, date, time, 30, user_id=state.get("user_id", "user-1"))
    text = f"I have prepared '{title}' on {format_date(date)} at {time}."
    if clashes:
        text += " Warning: it clashes with " + ", ".join(f"'{c['title']}'" for c in clashes) + "."
    return {"calendar_info": text, "approval_ids": [approval["approval_id"]]}


def calendar_node(state):
    message = state.get("user_message", "")
    if is_booking_request(message):
        return _prepare_booking(message, state)
    return {"calendar_info": check_calendar(day_filter(message))}
