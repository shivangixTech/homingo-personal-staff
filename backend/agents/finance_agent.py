"""Finance agent node: check bills and prepare payments for approval.

This node never pays a bill by itself. When the user asks to pay, it
works out *which* bill is meant and creates a pending approval tied to
that one bill. `POST /approvals/{id}/approve` is the only place that
executes the (simulated) payment.

Which bill?
  1. A bill whose keywords appear in the message ("bijli", "internet"...).
  2. Otherwise the bill discussed in the previous turn ("pay it").
  3. Otherwise, if exactly one bill is unpaid, that bill.
  4. Otherwise ask the user which bill. No approval is created.
"""

from __future__ import annotations

from typing import Any

from backend.agents.actions import prepare_bill_payment
from backend.agents.intents import contains_any, is_pay_request, normalise
from backend.agents.tools import check_bills, format_amount, format_date
from backend.database.store import STORE
from backend.security.audit import add_audit_entry


def match_bills(text: str, bills: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Bills whose name or keywords appear in `text`."""
    text = normalise(text)
    return [bill for bill in bills if contains_any(text, [bill["name"].lower(), *bill.get("keywords", [])])]


def _bill_list(bills: list[dict[str, Any]]) -> str:
    return ", ".join(f"{b['name']} ({format_amount(b['amount'], b['currency'])})" for b in bills)


def finance_node(state):
    """Check bills; create one approval when a payment is asked for."""
    message = state.get("user_message", "")
    all_bills = STORE.bills()
    mentioned = match_bills(message, all_bills)
    result: dict[str, Any] = {"bill_info": check_bills()}
    if len(mentioned) == 1:
        result["last_bill_id"] = mentioned[0]["id"]

    if not is_pay_request(message):
        return result

    unpaid = [b for b in all_bills if b["status"] != "paid"]
    if mentioned:
        candidates = mentioned
    elif state.get("last_bill_id") and STORE.bill(state["last_bill_id"]):
        candidates = [STORE.bill(state["last_bill_id"])]
    else:
        candidates = unpaid if len(unpaid) == 1 else []

    if not candidates:
        result["bill_info"] = (
            "Which bill should I pay? Unpaid bills: " + _bill_list(unpaid) + "."
            if unpaid
            else "All bills are already paid. There is nothing to pay."
        )
        add_audit_entry("payment_clarification", "Asked the user which bill to pay.")
        return result

    if len(candidates) > 1:
        result["bill_info"] = (
            "You mentioned more than one bill. For safety I prepare one payment "
            "at a time. Which one first? " + _bill_list(candidates) + "."
        )
        add_audit_entry("payment_clarification", "Several bills matched; asked the user.")
        return result

    bill = candidates[0]
    result["last_bill_id"] = bill["id"]
    if bill["status"] == "paid":
        result["bill_info"] = f"The {bill['name']} is already paid. Nothing to do."
        return result

    approval = prepare_bill_payment(bill["id"], state.get("user_id", "user-1"))
    result["bill_info"] = (
        f"I have prepared the payment of the {bill['name']}: "
        f"{format_amount(bill['amount'], bill['currency'])}, due {format_date(bill['due_date'])}."
    )
    result["approval_ids"] = [approval["approval_id"]]
    return result
