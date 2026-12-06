"""Read-only tools used by the specialist agents.

No tool here sends mail, books an appointment, or pays a bill.
Anything that changes state must go through the approval engine in
`backend/security/approvals.py`.

To connect real Gmail / Calendar later, replace the `STORE.*()` reads
below with API calls; the agents and endpoints do not change.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from backend.config import get_settings
from backend.database.store import STORE
from backend.integrations.govt_rules import get_form_summary


# ---- formatting helpers ----------------------------------------------------
def format_amount(amount: int | float, currency: str = "Rs") -> str:
    value = int(amount) if float(amount).is_integer() else round(float(amount), 2)
    return f"{currency} {value}"


def format_date(iso_date: str) -> str:
    """'2026-11-28' -> '28 Nov 2026'."""
    try:
        day = dt.date.fromisoformat(iso_date)
    except ValueError:
        return iso_date
    return f"{day.day} {day.strftime('%b %Y')}"


def relative_days(iso_date: str) -> str:
    """Human hint relative to 'today' ('today', 'in 3 days', '2 days ago')."""
    try:
        delta = (dt.date.fromisoformat(iso_date) - get_settings().today).days
    except ValueError:
        return ""
    if delta == 0:
        return "today"
    if delta == 1:
        return "tomorrow"
    if delta == -1:
        return "yesterday"
    return f"in {delta} days" if delta > 0 else f"{-delta} days ago"


def _event_window(event: dict[str, Any]) -> tuple[dt.datetime, dt.datetime]:
    start = dt.datetime.fromisoformat(f"{event['date']}T{event['time']}")
    end = start + dt.timedelta(minutes=int(event.get("duration_minutes", 30)))
    return start, end


def find_clashes(events: list[dict[str, Any]]) -> list[tuple[dict, dict]]:
    """Return pairs of events whose time windows overlap."""
    clashes = []
    ordered = sorted(events, key=lambda e: _event_window(e)[0])
    for i, first in enumerate(ordered):
        first_end = _event_window(first)[1]
        for second in ordered[i + 1 :]:
            if _event_window(second)[0] < first_end:
                clashes.append((first, second))
            else:
                break
    return clashes


# ---- tools -------------------------------------------------------------------
def check_bills() -> str:
    """Short summary of unpaid bills (and which are already paid)."""
    bills = STORE.bills()
    unpaid = [b for b in bills if b["status"] != "paid"]
    paid = [b for b in bills if b["status"] == "paid"]
    if not unpaid:
        return "All bills are paid. Nothing is due."
    parts = [
        f"{b['name']} {format_amount(b['amount'], b['currency'])}, due "
        f"{format_date(b['due_date'])} ({relative_days(b['due_date'])})"
        for b in sorted(unpaid, key=lambda b: b["due_date"])
    ]
    total = sum(b["amount"] for b in unpaid)
    text = f"Due bills: {'; '.join(parts)}. Total due: {format_amount(total)}."
    if paid:
        text += " Already paid: " + ", ".join(b["name"] for b in paid) + "."
    return text


def check_calendar(day: str | None = None) -> str:
    """Short summary of calendar events. `day` is None, 'today' or 'tomorrow'."""
    events = STORE.events()
    label = "Calendar"
    if day in {"today", "tomorrow"}:
        target = get_settings().today + dt.timedelta(days=0 if day == "today" else 1)
        events = [e for e in events if e["date"] == target.isoformat()]
        label = f"Calendar for {day} ({format_date(target.isoformat())})"
        if not events:
            return f"{label}: nothing is planned."
    events.sort(key=lambda e: (e["date"], e["time"]))
    parts = [f"{format_date(e['date'])} at {e['time']}: {e['title']}" for e in events]
    text = f"{label}: {'; '.join(parts)}."
    clashes = find_clashes(events)
    if clashes:
        text += " Clash: " + "; ".join(f"'{a['title']}' overlaps '{b['title']}'" for a, b in clashes) + "."
    else:
        text += " No clashes."
    return text


def read_mail() -> str:
    """Short summary of the important mails."""
    mails = STORE.mails()
    important = [m for m in mails if m["important"]]
    other = len(mails) - len(important)
    if not important:
        return "No important mails."
    parts = [f"{m['subject']} - {m['summary']}" for m in important]
    text = f"{len(important)} important mails: " + "; ".join(parts)
    if other:
        text += f" ({other} other mail{'s' if other != 1 else ''} not important.)"
    return text


def track_refund() -> str:
    """Short summary of every pending refund, with a follow-up draft."""
    refunds = [r for r in STORE.refunds() if r["status"] != "refunded"]
    if not refunds:
        return "No refunds are pending."
    parts = []
    for refund in refunds:
        parts.append(
            f"Refund of {format_amount(refund['amount'], refund['currency'])} for order "
            f"{refund['order_id']} from the {refund['seller']} has been pending for "
            f"{refund['days_pending']} days."
        )
    first = refunds[0]
    parts.append(
        'Draft follow-up (not sent): "Hello, my refund for order '
        f"{first['order_id']} ({format_amount(first['amount'], first['currency'])}) "
        f'has been pending for {first["days_pending"]} days. Please share the status."'
    )
    return " ".join(parts)


def check_government_form() -> str:
    """Short summary of the government form status."""
    return get_form_summary()
