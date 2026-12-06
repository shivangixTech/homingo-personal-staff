"""Central orchestrator built with LangGraph.

Flow:

    router --(one or more intents, in parallel)--> specialist agents --> final
    router --(no intent)----------------------------------------------> final

The router is a keyword router (English, Hinglish, Hindi) on purpose:
it is fast, free and does not fail in a live demo. A message with
several topics ("today's meetings and the electricity bill") is sent
to several agents at once.

Memory: the graph is compiled with a MemorySaver checkpointer and each
user gets their own ``thread_id``. The state keeps a short ``history``
and the last bill discussed, so "pay it" works as a follow-up.
"""

from __future__ import annotations

import logging
from typing import Any

from langgraph.checkpoint.memory import MemorySaver
from langgraph.graph import END, StateGraph

from backend.agents.calendar_agent import calendar_node
from backend.agents.email_agent import email_node
from backend.agents.finance_agent import finance_node
from backend.agents.intents import detect_intents, is_pay_request
from backend.agents.refund_agent import refund_node
from backend.agents.state import StaffState
from backend.agents.task_agent import task_node
from backend.integrations.llm import rewrite_answer
from backend.security.audit import add_audit_entry, redact

logger = logging.getLogger(__name__)

INTENT_TO_NODE = {
    "email": "email_agent",
    "calendar": "calendar_agent",
    "finance": "finance_agent",
    "refund": "refund_agent",
    "task": "task_agent",
}

HELP_TEXT = (
    "Sorry, this is outside what I can do, so I am leaving it to you. "
    "I can help with mail, meetings, bills, refunds, and the shop licence "
    'renewal form. For example: "today\'s meetings", "pay the electricity '
    'bill", or "what is missing for the licence?"'
)


def router_node(state: StaffState) -> dict[str, Any]:
    """Pick the specialist agents for this message and reset per-turn fields.

    Without the reset, the checkpointer would carry the previous turn's
    results into this turn and every answer would repeat them.
    """
    message = state.get("user_message", "")
    intents = detect_intents(message)
    # "Pay it" after talking about a bill has no bill keyword, but it
    # is still a finance request.
    if not intents and is_pay_request(message) and state.get("last_bill_id"):
        intents = ["finance"]
    add_audit_entry("router_decision", "Intents decided: " + (", ".join(intents) or "none"))
    return {
        "intents": intents,
        "mail_info": "",
        "calendar_info": "",
        "bill_info": "",
        "refund_info": "",
        "form_info": "",
        "approval_ids": None,
        "needs_approval": False,
        "approval_id": "",
        "final_answer": "",
        "rewritten_by_llm": False,
        "history": [{"role": "user", "text": redact(message, 200)}],
    }


def decide_next(state: StaffState) -> list[str]:
    """Return the node(s) to run next (fan-out when there are several intents)."""
    nodes = [INTENT_TO_NODE[i] for i in state.get("intents", []) if i in INTENT_TO_NODE]
    return nodes or ["final"]


def compose_answer(state: StaffState) -> str:
    """Join the agent results into one answer (template, no LLM)."""
    parts = [
        state[key]
        for key in ("mail_info", "calendar_info", "bill_info", "refund_info", "form_info")
        if state.get(key)
    ]
    ids = state.get("approval_ids") or []
    if ids:
        label = "Approval id" if len(ids) == 1 else "Approval ids"
        parts.append(
            f"This needs your approval before I do it. {label}: {', '.join(ids)}. "
            "Approve to continue, or reject to cancel. Nothing has been done yet."
        )
    if not parts:
        add_audit_entry("handoff_to_human", "No supported intent; left to the user.")
        return HELP_TEXT
    return " ".join(parts)


def final_node(state: StaffState) -> dict[str, Any]:
    """Build the answer; let Gemini rephrase it only if all facts survive."""
    answer = compose_answer(state)
    answer, rewritten = rewrite_answer(answer, state.get("language", "en"))
    ids = state.get("approval_ids") or []
    return {
        "needs_approval": bool(ids),
        "approval_id": ids[0] if ids else "",
        "final_answer": answer,
        "rewritten_by_llm": rewritten,
        "history": [{"role": "assistant", "text": answer[:500]}],
    }


def build_graph():
    """Build and compile the LangGraph graph."""
    graph = StateGraph(StaffState)
    graph.add_node("router", router_node)
    graph.add_node("email_agent", email_node)
    graph.add_node("calendar_agent", calendar_node)
    graph.add_node("finance_agent", finance_node)
    graph.add_node("refund_agent", refund_node)
    graph.add_node("task_agent", task_node)
    graph.add_node("final", final_node)

    graph.set_entry_point("router")
    graph.add_conditional_edges("router", decide_next, [*INTENT_TO_NODE.values(), "final"])
    for node in INTENT_TO_NODE.values():
        graph.add_edge(node, "final")
    graph.add_edge("final", END)
    return graph.compile(checkpointer=MemorySaver())


# One compiled graph for the whole app.
APP_GRAPH = build_graph()


def run_chat(user_message: str, thread_id: str = "user-1", language: str = "en") -> dict[str, Any]:
    """Run one chat message through the graph and return the final state."""
    add_audit_entry("chat_received", "Message received: " + redact(user_message), actor="user")
    result = APP_GRAPH.invoke(
        {"user_message": user_message, "user_id": thread_id, "language": language},
        config={"configurable": {"thread_id": thread_id}},
    )
    add_audit_entry(
        "chat_answered",
        "Intents: "
        + (", ".join(result.get("intents", [])) or "none")
        + ". Needs approval: "
        + str(bool(result.get("needs_approval", False))),
    )
    return result


def reset_memory() -> None:
    """Forget every conversation. Only used by the tests."""
    global APP_GRAPH
    APP_GRAPH = build_graph()
