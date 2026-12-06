"""Optional Gemini integration, used only to *rewrite* answers.

The agents build every answer from the data with fixed templates.
Gemini may only rephrase that answer (in simple English or Hindi).
Because a language model can change a number by mistake, every
rewrite is checked: if any amount, date, order number or approval id
from the template is missing in the rewrite, the rewrite is thrown
away and the template answer is used. A wrong amount on a bill is
worse than a plain sentence.
"""

from __future__ import annotations

import logging
import re
from functools import lru_cache
from typing import Any

from backend.config import get_settings

logger = logging.getLogger(__name__)

_NUMBER = re.compile(r"\d+(?:[.,]\d+)*")
_APPROVAL_ID = re.compile(r"APR-\d+")

LANGUAGE_NAMES = {"en": "simple English", "hi": "simple Hindi (Devanagari script)"}


@lru_cache(maxsize=1)
def get_llm() -> Any | None:
    """Return a Gemini chat model, or None when no key is set."""
    settings = get_settings()
    if not settings.gemini_api_key:
        logger.warning(
            "GEMINI_API_KEY is not set. The backend runs in sample-data mode with template answers."
        )
        return None
    try:
        from langchain_google_genai import ChatGoogleGenerativeAI

        return ChatGoogleGenerativeAI(
            model=settings.gemini_model,
            google_api_key=settings.gemini_api_key,
            temperature=0,
            timeout=settings.llm_timeout_seconds,
            max_retries=1,
        )
    except Exception as exc:  # noqa: BLE001 - fall back to templates
        logger.warning("Could not start Gemini (%s). Using template answers.", exc)
        return None


def _facts(text: str) -> set[str]:
    numbers = {n.replace(",", "") for n in _NUMBER.findall(text)}
    return numbers | set(_APPROVAL_ID.findall(text))


def preserves_facts(original: str, rewritten: str) -> bool:
    """True if every number and approval id in `original` is in `rewritten`."""
    return _facts(original) <= _facts(rewritten)


def rewrite_answer(answer: str, language: str = "en", llm: Any | None = None) -> tuple[str, bool]:
    """Rewrite `answer` with the LLM. Returns (text, was_rewritten)."""
    llm = llm if llm is not None else get_llm()
    if llm is None:
        return answer, False
    target = LANGUAGE_NAMES.get(language, LANGUAGE_NAMES["en"])
    prompt = (
        f"Rewrite the text below in {target} for a small shop owner. "
        "Use short sentences. Keep every number, amount, date and id exactly "
        "as written, using the same digits (do not convert digits to words). "
        "Do not add any fact that is not in the text. Reply with the rewritten "
        "text only.\n\n"
        f"TEXT:\n{answer}"
    )
    try:
        result = llm.invoke(prompt)
        content = getattr(result, "content", "") or ""
        if isinstance(content, list):  # some models return content parts
            content = " ".join(
                part.get("text", "") if isinstance(part, dict) else str(part) for part in content
            )
        rewritten = str(content).strip()
    except Exception as exc:  # noqa: BLE001 - keep the template answer
        logger.warning("Gemini rewrite failed (%s). Using template answer.", exc)
        return answer, False
    if not rewritten:
        return answer, False
    if not preserves_facts(answer, rewritten):
        logger.warning("Gemini rewrite changed or dropped a number. Using template answer.")
        return answer, False
    return rewritten, True
