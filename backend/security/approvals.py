"""Approval engine (human in the loop).

Paying a bill, sending a mail, or booking an appointment must create
a *pending* approval first. Nothing is executed until the user
approves it through `POST /approvals/{approval_id}/approve`.

State machine:

    pending --approve--> approved (executed)
    pending --reject---> rejected (nothing executed)
    pending --execute fails--> failed

Kinds: pay_bill (target: bill id), send_mail (target: mail id),
book_event (target: "<date>T<time>").

A decided approval can never be decided again (409 Conflict in the API).
Each approval is tied to one concrete target (for example `bill-2`),
so approving it can only ever act on that target.
"""

from __future__ import annotations

import datetime as dt
import itertools
import threading
from typing import Any

from backend.database.store import STORE
from backend.security.audit import add_audit_entry

PENDING, APPROVED, REJECTED, FAILED = "pending", "approved", "rejected", "failed"

APPROVALS: dict[str, dict[str, Any]] = {}
_LOCK = threading.RLock()
_IDS = itertools.count(1)


class ApprovalNotFound(LookupError):
    pass


class ApprovalAlreadyDecided(RuntimeError):
    def __init__(self, approval: dict[str, Any]):
        super().__init__(f"Approval {approval['approval_id']} is already {approval['status']}.")
        self.approval = approval


def _now() -> str:
    return dt.datetime.now(dt.UTC).isoformat(timespec="seconds")


def create_approval(
    *,
    kind: str,
    target_id: str,
    action: str,
    amount: int | None = None,
    currency: str = "Rs",
    detail: str = "",
    user_id: str = "user-1",
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Create a pending approval, or return the existing pending one
    for the same target, so asking twice never creates two payments."""
    with _LOCK:
        existing = find_pending(kind, target_id)
        if existing is not None:
            return existing
        approval_id = f"APR-{next(_IDS)}"
        approval = {
            "approval_id": approval_id,
            "kind": kind,
            "target_id": target_id,
            "action": action,
            "amount": amount,
            "currency": currency,
            "amount_display": f"{currency} {amount}" if amount is not None else None,
            "detail": detail,
            "payload": dict(payload or {}),
            "user_id": user_id,
            "status": PENDING,
            "executed": False,
            "created_at": _now(),
            "decided_at": None,
            "result": None,
        }
        APPROVALS[approval_id] = approval
    add_audit_entry(
        "approval_created",
        f"Approval {approval_id} created for: {action}"
        + (f" {currency} {amount}" if amount is not None else ""),
        approval_id=approval_id,
    )
    return dict(approval)


def find_pending(kind: str, target_id: str) -> dict[str, Any] | None:
    with _LOCK:
        for approval in APPROVALS.values():
            if (
                approval["status"] == PENDING
                and approval["kind"] == kind
                and approval["target_id"] == target_id
            ):
                return dict(approval)
    return None


def _execute(approval: dict[str, Any]) -> str:
    """Run the simulated action. Returns a short result text."""
    if approval["kind"] == "pay_bill":
        reference = "SIM-" + approval["approval_id"]
        bill = STORE.mark_bill_paid(approval["target_id"], reference)
        return f"{bill['name']} marked as paid (simulated, reference {reference})."
    if approval["kind"] == "send_mail":
        mail = STORE.mark_mail_replied(approval["target_id"], approval["payload"]["reply_text"])
        return f"Reply to '{mail['subject']}' sent (simulated)."
    if approval["kind"] == "book_event":
        event = STORE.add_event(approval["payload"])
        return f"'{event['title']}' added to the calendar on {event['date']} at {event['time']}."
    raise ValueError(f"Unknown approval kind: {approval['kind']}")


def approve_approval(approval_id: str) -> dict[str, Any]:
    """Approve a pending approval and execute the simulated action."""
    with _LOCK:
        approval = APPROVALS.get(approval_id)
        if approval is None:
            raise ApprovalNotFound(approval_id)
        if approval["status"] != PENDING:
            raise ApprovalAlreadyDecided(dict(approval))
        approval["decided_at"] = _now()
        try:
            approval["result"] = _execute(approval)
        except (KeyError, ValueError) as exc:
            approval["status"] = FAILED
            approval["result"] = f"Could not execute: {exc}"
            add_audit_entry(
                "approval_failed",
                f"Approval {approval_id} failed: {exc}",
                actor="system",
                approval_id=approval_id,
            )
            return dict(approval)
        approval["status"] = APPROVED
        approval["executed"] = True
        result = dict(approval)
    add_audit_entry(
        "approval_approved",
        f"Approval {approval_id} approved and executed (simulated): {result['action']}",
        actor="user",
        approval_id=approval_id,
    )
    return result


def reject_approval(approval_id: str) -> dict[str, Any]:
    """Reject a pending approval. Nothing is executed."""
    with _LOCK:
        approval = APPROVALS.get(approval_id)
        if approval is None:
            raise ApprovalNotFound(approval_id)
        if approval["status"] != PENDING:
            raise ApprovalAlreadyDecided(dict(approval))
        approval["status"] = REJECTED
        approval["decided_at"] = _now()
        approval["result"] = "Rejected. Nothing was executed."
        result = dict(approval)
    add_audit_entry(
        "approval_rejected",
        f"Approval {approval_id} rejected. Nothing was executed: {result['action']}",
        actor="user",
        approval_id=approval_id,
    )
    return result


def get_approval(approval_id: str) -> dict[str, Any] | None:
    with _LOCK:
        approval = APPROVALS.get(approval_id)
        return dict(approval) if approval else None


def list_approvals(status: str | None = None) -> list[dict[str, Any]]:
    """All approvals, newest first, optionally filtered by status."""
    with _LOCK:
        items = [dict(a) for a in APPROVALS.values()]
    if status:
        items = [a for a in items if a["status"] == status]
    return sorted(items, key=lambda a: int(a["approval_id"].split("-")[1]), reverse=True)


def reset_approvals() -> None:
    """Remove all approvals. Only used by the tests."""
    global _IDS
    with _LOCK:
        APPROVALS.clear()
        _IDS = itertools.count(1)
