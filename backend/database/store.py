"""In-memory data store.

The store is seeded from `backend/integrations/sample_data.py` and is
the single place where runtime data is read and changed. Every read
returns a copy, so callers can never change the store by accident.

Swap this class for a real database (SQLite/Postgres) later; the
agents and API only use the public methods below.
"""

from __future__ import annotations

import copy
import threading
from typing import Any

from backend.integrations import sample_data


class DataStore:
    """Thread-safe in-memory store for mails, events, bills, refunds and forms."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.reset()

    def reset(self) -> None:
        """Restore the seed data. Used at start-up and by the tests."""
        with self._lock:
            self._mails = copy.deepcopy(sample_data.MAILS)
            self._events = copy.deepcopy(sample_data.EVENTS)
            self._bills = copy.deepcopy(sample_data.BILLS)
            self._refunds = copy.deepcopy(sample_data.REFUNDS)
            self._form = copy.deepcopy(sample_data.GOVERNMENT_FORM)

    # ---- reads -----------------------------------------------------------
    def mails(self) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self._mails)

    def events(self) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self._events)

    def bills(self) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self._bills)

    def unpaid_bills(self) -> list[dict[str, Any]]:
        return [bill for bill in self.bills() if bill["status"] != "paid"]

    def bill(self, bill_id: str) -> dict[str, Any] | None:
        with self._lock:
            for bill in self._bills:
                if bill["id"] == bill_id:
                    return copy.deepcopy(bill)
        return None

    def refunds(self) -> list[dict[str, Any]]:
        with self._lock:
            return copy.deepcopy(self._refunds)

    def government_form(self) -> dict[str, Any]:
        with self._lock:
            return copy.deepcopy(self._form)

    # ---- writes ----------------------------------------------------------
    def mark_bill_paid(self, bill_id: str, reference: str) -> dict[str, Any]:
        """Mark a bill as paid (simulated). Raises KeyError if unknown."""
        with self._lock:
            for bill in self._bills:
                if bill["id"] == bill_id:
                    if bill["status"] == "paid":
                        raise ValueError(f"{bill_id} is already paid.")
                    bill["status"] = "paid"
                    bill["payment_reference"] = reference
                    return copy.deepcopy(bill)
        raise KeyError(bill_id)

    def mail(self, mail_id: str) -> dict[str, Any] | None:
        with self._lock:
            for mail in self._mails:
                if mail["id"] == mail_id:
                    return copy.deepcopy(mail)
        return None

    def mark_mail_replied(self, mail_id: str, reply_text: str) -> dict[str, Any]:
        """Record a (simulated) sent reply. Raises KeyError if unknown."""
        with self._lock:
            for mail in self._mails:
                if mail["id"] == mail_id:
                    mail["replied"] = True
                    mail["reply_text"] = reply_text
                    return copy.deepcopy(mail)
        raise KeyError(mail_id)

    def add_event(self, event: dict[str, Any]) -> dict[str, Any]:
        """Add a calendar event and return it with its new id."""
        with self._lock:
            event = {**copy.deepcopy(event), "id": f"event-{len(self._events) + 1}"}
            while any(e["id"] == event["id"] for e in self._events):
                event["id"] = event["id"] + "b"
            self._events.append(event)
            return copy.deepcopy(event)


STORE = DataStore()
