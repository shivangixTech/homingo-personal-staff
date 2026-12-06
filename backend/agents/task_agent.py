"""Task agent node: government forms (read-only).

The agent knows the checklist, but it does not know which *other*
documents the office will accept. Such questions are passed back to
the user (a human) instead of guessing.
"""

from backend.agents.intents import contains_any, normalise
from backend.agents.tools import check_government_form
from backend.security.audit import add_audit_entry

UNCLEAR_WORDS = [
    "accept",
    "accepted",
    "valid",
    "allowed",
    "instead of",
    "can i use",
    "chalega",
    "rent agreement",
    "deadline",
    "fine",
    "penalty",
    "fee",
]

HANDOFF = (
    " I cannot confirm this from the rules I have. Please check with the "
    "local licence office; I have not taken any action."
)


def task_node(state):
    """Check the government form status and store it in the state."""
    text = check_government_form()
    if contains_any(normalise(state.get("user_message", "")), UNCLEAR_WORDS):
        add_audit_entry("handoff_to_human", "Form question outside the known rules.")
        text += HANDOFF
    return {"form_info": text}
