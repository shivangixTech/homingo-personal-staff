# 🔌 API reference

Base URL (local): `http://127.0.0.1:8000` · Interactive docs: `/docs` (Swagger) and `/redoc`.
From the frontend dev server the same API is reachable under `/api/*` (Vite proxy).

## Authentication
If the server has `API_TOKEN` set, every endpoint except `GET /` and `GET /health` needs:
```
Authorization: Bearer <API_TOKEN>
```
Missing or wrong token → `401 {"detail": "Missing or wrong API token."}`. With no token configured the API is open (demo mode).

## Errors
| Code | When |
|---|---|
| 400 | Empty chat message, empty audio file, bad event date/time, empty reply |
| 401 | Token required and missing/wrong |
| 404 | Unknown approval / bill / mail / refund |
| 409 | Approval already decided; bill already paid |
| 413 | Message longer than `MAX_MESSAGE_CHARS`; audio larger than `MAX_AUDIO_BYTES` |
| 415 | Uploaded file is not audio |
| 422 | Body fails validation (bad `user_id`, `language` not `en`/`hi`, bad status filter…) |

409 bodies include the current approval: `{"detail": {"message": "Approval is already approved. Nothing was changed.", "approval": {...}}}`.

---

## Health
### `GET /health`
```json
{"status": "ok", "version": "0.2.0", "mode": "sample-data", "auth": "off"}
```
`mode` is `gemini` when a key is configured.

## Chat
### `POST /chat`
```json
{"message": "Pay the internet bill", "user_id": "user-1", "language": "en"}
```
- `user_id`: `^[A-Za-z0-9_-]{1,64}$`, default `user-1`. Each user has separate memory.
- `language`: `en` (default) or `hi` (Hindi rewrite needs Gemini).

Response:
```json
{
  "reply": "I have prepared the payment of the Internet bill: Rs 799, due 5 Dec 2026. This needs your approval before I do it. Approval id: APR-1. Approve to continue, or reject to cancel. Nothing has been done yet.",
  "needs_approval": true,
  "approval_id": "APR-1",
  "approval_ids": ["APR-1"],
  "intents": ["finance"],
  "rewritten_by_llm": false
}
```
`approval_ids` can hold several ids when one message asks for several actions.

## Dashboard
### `GET /dashboard/summary`
```json
{
  "today": "2026-11-25",
  "meetings_today": 2,
  "important_mails": 4,
  "bills_due": 3,
  "total_due": 10539,
  "bills": [{"id": "bill-1", "name": "Electricity bill", "amount": 1240, "currency": "Rs", "due_date": "2026-11-28", "status": "due", "keywords": ["electricity", "..."]}],
  "refunds_pending": 1,
  "refunds": [{"id": "refund-1", "order_id": "8891", "amount": 1999, "days_pending": 7, "seller": "online store", "...": "..."}],
  "pending_approvals": 0,
  "events": ["..."],
  "events_today": ["..."],
  "clashes": [],
  "government_form": {"service": "Shop licence renewal", "documents_present": ["Aadhaar"], "documents_missing": ["Address proof"], "required_documents": ["Aadhaar", "Address proof"], "ready_to_file": false, "status": "waiting for documents", "next_step": "Submit address proof, then the renewal form can be filed."}
}
```

## Read data
| Endpoint | Returns |
|---|---|
| `GET /mails?important_only=false` | `{"items": [{"id","from","subject","summary","important","replied?","reply_text?"}]}` |
| `GET /events` | `{"items": [{"id","title","date","time","duration_minutes","location","note"}]}` sorted by time |
| `GET /bills` | `{"items": [...]}` sorted by due date (`status`: `due` / `paid`, `payment_reference` once paid) |
| `GET /refunds` | `{"items": [...]}` |
| `GET /government-form` | checklist object (see dashboard) |

## Prepare actions (all return a **pending approval**)
### `POST /bills/{bill_id}/pay`
Body optional: `{"user_id": "web-user"}`. Asking again returns the same pending approval. `404` unknown bill, `409` already paid.

### `POST /mails/{mail_id}/reply`
```json
{"text": "Namaste! We open at 9 am.", "user_id": "web-user"}
```

### `POST /events`
```json
{"title": "Bank visit", "date": "2026-11-25", "time": "11:15", "duration_minutes": 30, "note": ""}
```
Response is the approval plus `"clashes": ["event-1"]`.

### `POST /refunds/{refund_id}/draft`
```json
{"draft": "Hello, my refund for order 8891 (Rs 1999) has been pending for 7 days. Please share the status.", "sent": "no"}
```

## Approvals
Approval object:
```json
{
  "approval_id": "APR-1", "kind": "pay_bill", "target_id": "bill-3",
  "action": "pay internet bill", "amount": 799, "currency": "Rs", "amount_display": "Rs 799",
  "detail": "Internet bill, Rs 799, due 5 Dec 2026. Simulated payment only.",
  "payload": {}, "user_id": "user-1",
  "status": "pending", "executed": false,
  "created_at": "2026-12-06T17:37:23+00:00", "decided_at": null, "result": null
}
```
`kind`: `pay_bill` · `send_mail` · `book_event`. `status`: `pending` · `approved` · `rejected` · `failed`.

| Endpoint | Notes |
|---|---|
| `GET /approvals?status=pending` | newest first; filter optional |
| `GET /approvals/{id}` | 404 if unknown |
| `POST /approvals/{id}/approve` | executes (simulated); adds `message`; 409 if decided |
| `POST /approvals/{id}/reject` | nothing executed; 409 if decided |

## Audit log
### `GET /audit-log?limit=50&newest_first=true`
```json
{"entries": [{"id": 7, "time": "2026-12-06T17:37:23+00:00", "event": "approval_approved", "actor": "user", "detail": "Approval APR-1 approved and executed (simulated): pay internet bill", "approval_id": "APR-1"}]}
```
Events: `chat_received`, `router_decision`, `chat_answered`, `approval_created|approved|rejected|failed`, `payment_clarification`, `handoff_to_human`, `data_read`, `voice_transcribe`. User text is redacted (long numbers → `####1234`, e-mails → `[email]`).

## Voice (stubs)
- `POST /voice/transcribe` — multipart `file` (audio/*). Returns `{"text", "language", "source": "stt-stub", "note"}`.
- `POST /voice/speak` — `{"text": "...", "language": "hi"}` → `{"text", "language", "audio_url": null, "source": "tts-stub"}`.
