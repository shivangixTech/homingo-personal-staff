"""HTTP API for the Personal Staff backend (FastAPI).

Run:  uvicorn main:app --reload
Docs: http://127.0.0.1:8000/docs
"""

from __future__ import annotations

import hmac
import logging
from typing import Any, Literal

from fastapi import APIRouter, Depends, FastAPI, File, Header, HTTPException, Query, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from backend.agents.actions import (
    ActionError,
    prepare_bill_payment,
    prepare_event,
    prepare_mail_reply,
    refund_follow_up_draft,
)
from backend.agents.orchestrator import run_chat
from backend.agents.tools import find_clashes
from backend.config import get_settings
from backend.database.store import STORE
from backend.integrations.govt_rules import get_form_checklist
from backend.integrations.llm import get_llm
from backend.integrations.voice_stt import transcribe_audio
from backend.integrations.voice_tts import speak_text
from backend.security.approvals import (
    ApprovalAlreadyDecided,
    ApprovalNotFound,
    approve_approval,
    get_approval,
    list_approvals,
    reject_approval,
)
from backend.security.audit import add_audit_entry, get_audit_log

__version__ = "0.2.0"

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)
settings = get_settings()

app = FastAPI(
    title="Personal Staff Backend",
    version=__version__,
    description=(
        "A personal chief of staff for a small shop owner. Reads mail, calendar, "
        "bills, refunds and one government form. Every risky action needs approval."
    ),
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization", "Content-Type"],
)


# ---- auth ----------------------------------------------------------------------
def require_token(authorization: str | None = Header(default=None)) -> None:
    """When API_TOKEN is set, require `Authorization: Bearer <token>`."""
    expected = get_settings().api_token
    if not expected:
        return  # demo mode
    supplied = (authorization or "").removeprefix("Bearer ").strip()
    if not supplied or not hmac.compare_digest(supplied, expected):
        raise HTTPException(status_code=401, detail="Missing or wrong API token.")


api = APIRouter(dependencies=[Depends(require_token)])


# ---- models ----------------------------------------------------------------------
class ChatRequest(BaseModel):
    """Request body for POST /chat."""

    message: str = Field(..., min_length=1, examples=["Pay the electricity bill"])
    user_id: str = Field("user-1", pattern=r"^[A-Za-z0-9_-]{1,64}$")
    language: Literal["en", "hi"] = "en"


class ChatResponse(BaseModel):
    reply: str
    needs_approval: bool
    approval_id: str | None
    approval_ids: list[str]
    intents: list[str]
    rewritten_by_llm: bool


UserId = Field("user-1", pattern=r"^[A-Za-z0-9_-]{1,64}$")


class PayBillRequest(BaseModel):
    user_id: str = UserId


class MailReplyRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=2000)
    user_id: str = UserId


class NewEventRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=120)
    date: str = Field(..., pattern=r"^\d{4}-\d{2}-\d{2}$", examples=["2026-11-26"])
    time: str = Field(..., pattern=r"^\d{2}:\d{2}$", examples=["15:00"])
    duration_minutes: int = Field(30, ge=5, le=480)
    note: str = Field("", max_length=500)
    user_id: str = UserId


class SpeakRequest(BaseModel):
    """Request body for POST /voice/speak."""

    text: str = Field(..., min_length=1, max_length=2000)
    language: Literal["en", "hi"] = "hi"


# ---- public ----------------------------------------------------------------------
@app.get("/health")
def health() -> dict[str, Any]:
    """Health check. Use this to confirm the server is running."""
    return {
        "status": "ok",
        "version": __version__,
        "mode": "gemini" if get_llm() is not None else "sample-data",
        "auth": "token" if settings.api_token else "off",
    }


@app.get("/")
def home() -> dict[str, str]:
    """Short welcome message."""
    return {"message": "Personal Staff Backend is running. See /health and /docs."}


# ---- chat ------------------------------------------------------------------------
@api.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest) -> ChatResponse:
    """Send a message to the personal staff agent.

    When `needs_approval` is true, nothing has been executed yet.
    """
    message = request.message.strip()
    if not message:
        raise HTTPException(status_code=400, detail="Message must not be empty.")
    if len(message) > settings.max_message_chars:
        raise HTTPException(
            status_code=413,
            detail=f"Message is too long (max {settings.max_message_chars} characters).",
        )
    result = run_chat(message, thread_id=request.user_id, language=request.language)
    return ChatResponse(
        reply=result.get("final_answer", ""),
        needs_approval=bool(result.get("needs_approval", False)),
        approval_id=result.get("approval_id") or None,
        approval_ids=list(result.get("approval_ids") or []),
        intents=list(result.get("intents", [])),
        rewritten_by_llm=bool(result.get("rewritten_by_llm", False)),
    )


# ---- data ------------------------------------------------------------------------
@api.get("/dashboard/summary")
def dashboard_summary() -> dict[str, Any]:
    """One-page summary for the dashboard screen."""
    today = settings.today.isoformat()
    mails = STORE.mails()
    events = sorted(STORE.events(), key=lambda e: (e["date"], e["time"]))
    unpaid = sorted(STORE.unpaid_bills(), key=lambda b: b["due_date"])
    refunds = [r for r in STORE.refunds() if r["status"] != "refunded"]
    today_events = [e for e in events if e["date"] == today]
    return {
        "today": today,
        "meetings_today": len(today_events),
        "important_mails": sum(1 for m in mails if m["important"]),
        "bills_due": len(unpaid),
        "total_due": sum(b["amount"] for b in unpaid),
        "bills": unpaid,
        "refunds_pending": len(refunds),
        "refunds": refunds,
        "pending_approvals": len(list_approvals("pending")),
        "events": events,
        "events_today": today_events,
        "clashes": [[a["id"], b["id"]] for a, b in find_clashes(events)],
        "government_form": get_form_checklist(),
    }


@api.get("/mails")
def mails(important_only: bool = False) -> dict[str, Any]:
    items = STORE.mails()
    if important_only:
        items = [m for m in items if m["important"]]
    add_audit_entry("data_read", f"Mail list read ({len(items)} mails).")
    return {"items": items}


@api.get("/events")
def events() -> dict[str, Any]:
    return {"items": sorted(STORE.events(), key=lambda e: (e["date"], e["time"]))}


@api.get("/bills")
def bills() -> dict[str, Any]:
    return {"items": sorted(STORE.bills(), key=lambda b: b["due_date"])}


@api.get("/refunds")
def refunds() -> dict[str, Any]:
    return {"items": STORE.refunds()}


@api.get("/government-form")
def government_form() -> dict[str, Any]:
    return get_form_checklist()


# ---- actions (each one only creates a pending approval) ---------------------------
def _action(fn, *args, **kwargs):
    try:
        return fn(*args, **kwargs)
    except ActionError as exc:
        raise HTTPException(status_code=exc.status_code, detail=str(exc)) from None


@api.post("/bills/{bill_id}/pay")
def request_bill_payment(bill_id: str, body: PayBillRequest | None = None) -> dict[str, Any]:
    """Prepare a bill payment. Returns a *pending* approval; nothing is paid."""
    return _action(prepare_bill_payment, bill_id, (body or PayBillRequest()).user_id)


@api.post("/mails/{mail_id}/reply")
def request_mail_reply(mail_id: str, body: MailReplyRequest) -> dict[str, Any]:
    """Prepare a reply. Returns a *pending* approval; nothing is sent."""
    return _action(prepare_mail_reply, mail_id, body.text, body.user_id)


@api.post("/events")
def request_event(body: NewEventRequest) -> dict[str, Any]:
    """Prepare a calendar event. Returns a *pending* approval; nothing is booked."""
    approval, clashes = _action(
        prepare_event,
        body.title,
        body.date,
        body.time,
        body.duration_minutes,
        body.note,
        body.user_id,
    )
    return {**approval, "clashes": [c["id"] for c in clashes]}


@api.post("/refunds/{refund_id}/draft")
def draft_refund_follow_up(refund_id: str) -> dict[str, str]:
    """Draft a follow-up message for a refund. The draft is not sent."""
    return {"draft": _action(refund_follow_up_draft, refund_id), "sent": "no"}


# ---- approvals -------------------------------------------------------------------
@api.get("/approvals")
def approvals(
    status: Literal["pending", "approved", "rejected", "failed"] | None = None,
) -> dict[str, Any]:
    """List approvals, newest first."""
    return {"items": list_approvals(status)}


@api.get("/approvals/{approval_id}")
def get_one_approval(approval_id: str) -> dict[str, Any]:
    """Return one approval by id."""
    approval = get_approval(approval_id)
    if approval is None:
        raise HTTPException(status_code=404, detail="Approval not found.")
    return approval


def _decide(approval_id: str, approve: bool) -> dict[str, Any]:
    try:
        approval = approve_approval(approval_id) if approve else reject_approval(approval_id)
    except ApprovalNotFound:
        raise HTTPException(status_code=404, detail="Approval not found.") from None
    except ApprovalAlreadyDecided as exc:
        raise HTTPException(
            status_code=409,
            detail={
                "message": f"Approval is already {exc.approval['status']}. Nothing was changed.",
                "approval": exc.approval,
            },
        ) from None
    if approval["status"] == "failed":
        message = approval["result"]
    elif approve:
        message = "Approved and executed (simulated). No real payment was made."
    else:
        message = "Rejected. Nothing was executed."
    return {**approval, "message": message}


@api.post("/approvals/{approval_id}/approve")
def approve(approval_id: str) -> dict[str, Any]:
    """Approve a pending approval. This executes the simulated action."""
    return _decide(approval_id, approve=True)


@api.post("/approvals/{approval_id}/reject")
def reject(approval_id: str) -> dict[str, Any]:
    """Reject a pending approval. Nothing is executed."""
    return _decide(approval_id, approve=False)


# ---- audit -----------------------------------------------------------------------
@api.get("/audit-log")
def audit_log(
    limit: int | None = Query(default=None, ge=1, le=1000),
    newest_first: bool = False,
) -> dict[str, Any]:
    """Return the audit log: what the agent read, decided, and approved."""
    return {"entries": get_audit_log(limit=limit, newest_first=newest_first)}


# ---- voice (stubs) ---------------------------------------------------------------
ALLOWED_AUDIO = {
    "audio/wav",
    "audio/x-wav",
    "audio/mpeg",
    "audio/mp3",
    "audio/webm",
    "audio/ogg",
    "audio/mp4",
    "audio/m4a",
    "audio/x-m4a",
    "application/octet-stream",
}


@api.post("/voice/transcribe")
async def voice_transcribe(file: UploadFile = File(...)) -> dict[str, Any]:
    """Voice-to-text endpoint (stub). Replace with Whisper / Sarvam AI."""
    if file.content_type and file.content_type.split(";")[0] not in ALLOWED_AUDIO:
        raise HTTPException(status_code=415, detail="Please upload an audio file.")
    audio_bytes = await file.read(settings.max_audio_bytes + 1)
    if len(audio_bytes) > settings.max_audio_bytes:
        raise HTTPException(status_code=413, detail="Audio file is too large.")
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Audio file is empty.")
    result = transcribe_audio(audio_bytes, filename=file.filename or "audio.wav")
    add_audit_entry("voice_transcribe", "Voice input received (stub).", actor="user")
    return result


@api.post("/voice/speak")
def voice_speak(request: SpeakRequest) -> dict[str, Any]:
    """Text-to-speech endpoint (stub). Replace with gTTS / Sarvam TTS."""
    return speak_text(request.text, language=request.language)


app.include_router(api)
