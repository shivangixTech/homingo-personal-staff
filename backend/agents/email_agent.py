"""Email agent node: read and summarise mail; prepare replies for approval.

Reading is free. Sending a reply is never done here: the agent drafts
the reply and creates a pending approval. The reply is only "sent"
(simulated) when the user approves it.
"""

from __future__ import annotations

import re
from typing import Any

from backend.agents.actions import prepare_mail_reply
from backend.agents.intents import contains_any, normalise
from backend.agents.tools import read_mail
from backend.database.store import STORE

SEND_WORDS = ["reply", "respond", "answer", "send", "write back", "jawab", "जवाब"]
# Text after one of these is the reply content: reply to X "that ..." / "saying ..."
_CONTENT = re.compile(r"(?:\bthat\b|\bsaying\b|\bsay\b|:)\s*(.+)$", re.IGNORECASE)
_QUOTED = re.compile(r"[\"“](.+?)[\"”]")


def is_send_request(text: str) -> bool:
    return contains_any(normalise(text), SEND_WORDS)


def match_mail(text: str) -> list[dict[str, Any]]:
    """Mails whose sender is named in the message ("reply to the customer")."""
    text = normalise(text)
    return [m for m in STORE.mails() if contains_any(text, [m["from"].lower()])]


def extract_reply_text(message: str) -> str:
    quoted = _QUOTED.search(message)
    if quoted:
        return quoted.group(1).strip()
    match = _CONTENT.search(message)
    return match.group(1).strip().rstrip(".") + "." if match else ""


def email_node(state):
    message = state.get("user_message", "")
    if not is_send_request(message):
        return {"mail_info": read_mail()}

    mails = match_mail(message)
    if len(mails) != 1:
        senders = ", ".join(sorted({m["from"] for m in STORE.mails()}))
        return {"mail_info": f"Which mail should I reply to? Mails are from: {senders}."}
    mail = mails[0]
    reply_text = extract_reply_text(message)
    if not reply_text:
        return {
            "mail_info": (
                f"What should I say to the {mail['from']} about '{mail['subject']}'? "
                "For example: reply to the customer that the shop opens at 9 am."
            )
        }
    approval = prepare_mail_reply(mail["id"], reply_text, state.get("user_id", "user-1"))
    return {
        "mail_info": f'Draft reply to the {mail["from"]} (Re: {mail["subject"]}): "{reply_text}"',
        "approval_ids": [approval["approval_id"]],
    }
