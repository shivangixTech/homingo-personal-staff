"""Keyword intent detection (English, Hinglish and Hindi).

Why not plain `"form" in text`? Because substring matching sends
"inform" and "platform" to the government-form agent and "email me"
to the mail agent by accident. Latin keywords here are matched on
word boundaries; Devanagari keywords are matched as substrings
(regex word boundaries do not work reliably on Devanagari).

One message may have several intents ("today's meetings and the
electricity bill"), so `detect_intents` returns a list.
"""

from __future__ import annotations

import re

# Canonical order: this is also the order of the parts in the answer.
INTENT_ORDER = ["email", "calendar", "finance", "refund", "task"]

INTENT_KEYWORDS: dict[str, list[str]] = {
    "email": [
        "mail",
        "mails",
        "email",
        "emails",
        "e-mail",
        "inbox",
        "message",
        "messages",
        "reply",
        "respond",
        "मेल",
        "ईमेल",
        "संदेश",
    ],
    "calendar": [
        "meeting",
        "meetings",
        "calendar",
        "appointment",
        "appointments",
        "schedule",
        "event",
        "events",
        "delivery",
        "call with",
        "मीटिंग",
        "मुलाकात",
        "कैलेंडर",
        "अपॉइंटमेंट",
    ],
    "finance": [
        "bill",
        "bills",
        "pay",
        "paying",
        "payment",
        "payments",
        "due",
        "dues",
        "electricity",
        "bijli",
        "invoice",
        "bhugtan",
        "बिल",
        "भुगतान",
        "बिजली",
    ],
    "refund": [
        "refund",
        "refunds",
        "money back",
        "order 8891",
        "rifund",
        "रिफंड",
        "वापसी",
    ],
    "task": [
        "licence",
        "license",
        "form",
        "forms",
        "renewal",
        "renew",
        "aadhaar",
        "aadhar",
        "address proof",
        "document",
        "documents",
        "लाइसेंस",
        "फॉर्म",
        "आधार",
        "दस्तावेज़",
        "दस्तावेज",
    ],
}

# A request to actually pay something (as opposed to asking about a bill).
PAY_WORDS = ["pay", "paying", "payment", "bhugtan", "chuka", "chukao", "भुगतान", "चुका"]
NEGATION_WORDS = [
    "don't",
    "dont",
    "do not",
    "never",
    "not pay",
    "not to pay",
    "mat",
    "nahi",
    "nahin",
    "मत",
    "नहीं",
]
QUESTION_STARTS = (
    "when",
    "how much",
    "how many",
    "what",
    "which",
    "should",
    "do i",
    "did i",
    "is it",
    "kab",
    "kitna",
    "kya",
)
REQUEST_STARTS = ("please", "pls", "can you", "could you", "will you", "kindly")

TODAY_WORDS = ["today", "today's", "todays", "aaj", "आज"]
TOMORROW_WORDS = ["tomorrow", "tomorrow's", "kal", "कल"]


def _is_ascii(word: str) -> bool:
    return all(ord(ch) < 128 for ch in word)


def _compile(words: list[str]) -> re.Pattern[str] | None:
    ascii_words = [re.escape(w) for w in words if _is_ascii(w)]
    if not ascii_words:
        return None
    # (?<![a-z0-9]) / (?![a-z0-9]) are word boundaries that also work
    # next to apostrophes and hyphens.
    return re.compile(r"(?<![a-z0-9])(?:" + "|".join(ascii_words) + r")(?![a-z0-9])")


_PATTERNS = {
    name: (_compile(words), [w for w in words if not _is_ascii(w)]) for name, words in INTENT_KEYWORDS.items()
}


def contains_any(text: str, words: list[str]) -> bool:
    """True if `text` (already lower-cased) contains any of `words`."""
    pattern = _compile(words)
    if pattern is not None and pattern.search(text):
        return True
    return any(w in text for w in words if not _is_ascii(w))


def normalise(text: str) -> str:
    return " ".join(text.lower().replace("’", "'").split())


def detect_intents(text: str) -> list[str]:
    """Return the intents found in `text`, in canonical order."""
    text = normalise(text)
    found = []
    for name in INTENT_ORDER:
        pattern, native = _PATTERNS[name]
        if (pattern is not None and pattern.search(text)) or any(w in text for w in native):
            found.append(name)
    return found


def is_pay_request(text: str) -> bool:
    """True when the user asks to *pay* something, not just asks about it.

    "Pay the electricity bill" -> True
    "Can you pay the internet bill?" -> True
    "When do I have to pay the electricity bill?" -> False (question)
    "Don't pay the supplier yet" -> False (negated)
    """
    text = normalise(text)
    if not contains_any(text, PAY_WORDS):
        return False
    if contains_any(text, NEGATION_WORDS):
        return False
    if text.startswith(REQUEST_STARTS):
        return True
    if text.startswith(QUESTION_STARTS):
        return False
    return True


def day_filter(text: str) -> str | None:
    """Return "today", "tomorrow" or None."""
    text = normalise(text)
    if contains_any(text, TODAY_WORDS):
        return "today"
    if contains_any(text, TOMORROW_WORDS):
        return "tomorrow"
    return None
