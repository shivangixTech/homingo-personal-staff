"""Prepare actions for approval.

These functions are shared by the chat agents and the REST endpoints,
so a button in the UI and a chat message follow exactly the same rules.
None of them executes anything: each returns a *pending* approval.
"""

from __future__ import annotations

import datetime as dt
from typing import Any

from backend.agents.tools import find_clashes, format_amount, format_date
from backend.database.store import STORE
from backend.security.approvals import create_approval


class ActionError(ValueError):
    """The action cannot be prepared (unknown target, already done, bad input)."""

    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.status_code = status_code


def prepare_bill_payment(bill_id: str, user_id: str = "user-1") -> dict[str, Any]:
    bill = STORE.bill(bill_id)
    if bill is None:
        raise ActionError("Bill not found.", 404)
    if bill["status"] == "paid":
        raise ActionError(f"The {bill['name']} is already paid.", 409)
    return create_approval(
        kind="pay_bill",
        target_id=bill["id"],
        action=f"pay {bill['name'].lower()}",
        amount=bill["amount"],
        currency=bill["currency"],
        detail=(
            f"{bill['name']}, {format_amount(bill['amount'], bill['currency'])}, "
            f"due {format_date(bill['due_date'])}. Simulated payment only."
        ),
        user_id=user_id,
    )


def prepare_mail_reply(mail_id: str, reply_text: str, user_id: str = "user-1") -> dict[str, Any]:
    mail = STORE.mail(mail_id)
    if mail is None:
        raise ActionError("Mail not found.", 404)
    reply_text = " ".join(reply_text.split())
    if not reply_text:
        raise ActionError("Reply text must not be empty.")
    return create_approval(
        kind="send_mail",
        target_id=mail["id"],
        action=f"send reply to {mail['from']}",
        detail=f'Re: {mail["subject"]} - "{reply_text}"',
        payload={"reply_text": reply_text},
        user_id=user_id,
    )


def event_clashes(event: dict[str, Any]) -> list[dict[str, Any]]:
    new_event = {**event, "id": "new"}
    return [
        second if first["id"] == "new" else first
        for first, second in find_clashes([new_event, *STORE.events()])
        if "new" in (first["id"], second["id"])
    ]


def prepare_event(
    title: str,
    date: str,
    time: str,
    duration_minutes: int = 30,
    note: str = "",
    user_id: str = "user-1",
) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    """Return (approval, clashing events)."""
    title = " ".join(title.split())
    if not title:
        raise ActionError("Title must not be empty.")
    try:
        dt.datetime.fromisoformat(f"{date}T{time}")
    except ValueError:
        raise ActionError("Date must be YYYY-MM-DD and time HH:MM.") from None
    event = {
        "title": title,
        "date": date,
        "time": time,
        "duration_minutes": duration_minutes,
        "location": "",
        "note": note or "Booked by the assistant after approval.",
    }
    clashes = event_clashes(event)
    approval = create_approval(
        kind="book_event",
        target_id=f"{date}T{time}",
        action=f"book '{title}'",
        detail=f"{title} on {format_date(date)} at {time} ({duration_minutes} min)."
        + (" Clashes with: " + ", ".join(c["title"] for c in clashes) + "." if clashes else ""),
        payload=event,
        user_id=user_id,
    )
    return approval, clashes


def refund_follow_up_draft(refund_id: str) -> str:
    for refund in STORE.refunds():
        if refund["id"] == refund_id:
            return (
                f"Hello, my refund for order {refund['order_id']} "
                f"({format_amount(refund['amount'], refund['currency'])}) has been pending for "
                f"{refund['days_pending']} days. Please share the status."
            )
    raise ActionError("Refund not found.", 404)
