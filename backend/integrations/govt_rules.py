"""Rules for one government service: shop licence renewal.

This is sample rule data for the demo. It is not a real government
database and it does not call any real government service.
"""

from __future__ import annotations

from typing import Any

from backend.database.store import STORE

REQUIRED_DOCUMENTS = ["Aadhaar", "Address proof"]


def get_form_checklist() -> dict[str, Any]:
    """Return the checklist for the shop licence renewal.

    Missing documents are computed from the required list, so the
    checklist stays correct when a document is added to the form.
    """
    form = STORE.government_form()
    present = list(form["documents_present"])
    missing = [doc for doc in REQUIRED_DOCUMENTS if doc not in present]
    return {
        "service": form["service"],
        "documents_present": present,
        "documents_missing": missing,
        "required_documents": list(REQUIRED_DOCUMENTS),
        "ready_to_file": not missing,
        "status": form["status"] if missing else "ready to file",
        "next_step": form["next_step"] if missing else "All documents are present. The form can be filed.",
    }


def get_form_summary() -> str:
    """Return a short English summary of the form status."""
    checklist = get_form_checklist()
    present = ", ".join(checklist["documents_present"]) or "none"
    if checklist["ready_to_file"]:
        return (
            f"{checklist['service']}: all documents are present ({present}). "
            f"Next step: {checklist['next_step']}"
        )
    missing = ", ".join(checklist["documents_missing"])
    return (
        f"{checklist['service']}: present: {present}. Missing: {missing}. Next step: {checklist['next_step']}"
    )
