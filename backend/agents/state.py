"""Shared state for the personal staff agent graph."""

from __future__ import annotations

from typing import Annotated, TypedDict

HISTORY_LIMIT = 20


def _append_capped(history: list | None, new: list | None) -> list:
    """Reducer: append new turns and keep only the last HISTORY_LIMIT turns."""
    return ((history or []) + (new or []))[-HISTORY_LIMIT:]


def _merge_ids(current: list | None, new: list | None) -> list:
    """Reducer for approval ids. Writing None resets the list (new turn);
    writing a list appends, so parallel agents can each add an approval."""
    if new is None:
        return []
    return (current or []) + list(new)


class StaffState(TypedDict, total=False):
    """State passed between the nodes of the LangGraph graph.

    Per-turn fields (``*_info``, ``needs_approval``...) are reset by the
    router at the start of every turn. ``history`` and ``last_bill_id``
    are kept across turns by the checkpointer: this is the agent's
    memory for each ``thread_id``.
    """

    user_message: str
    user_id: str
    language: str
    intents: list[str]
    mail_info: str
    calendar_info: str
    bill_info: str
    refund_info: str
    form_info: str
    approval_ids: Annotated[list[str], _merge_ids]
    needs_approval: bool
    approval_id: str
    final_answer: str
    rewritten_by_llm: bool
    # memory across turns
    last_bill_id: str
    history: Annotated[list[dict], _append_capped]
