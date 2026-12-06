# 🔍 Audit report — `homingo-personal-staff`

**Scope:** the full repository at commit `045799f` (backend: FastAPI + LangGraph; frontend: React 19 + Vite).
**Method:** read every source file, ran the backend with a scripted smoke test, built and linted the frontend, and compared the README's promises with real behaviour.
**Result:** 30 issues found — **4 critical, 9 high, 11 medium, 6 low**. All are fixed in this change set; 81 automated tests now guard the fixes.

## Summary

| # | Severity | Area | Issue | Status |
|---|---|---|---|---|
| 1 | 🔴 Critical | Finance | Any "pay" request created an approval for the **electricity bill (Rs 1240)**, whatever bill was asked for | ✅ Fixed |
| 2 | 🔴 Critical | Frontend | Bills page "1-Click Pay" **bypassed the approval queue** and always said "$135.20" | ✅ Fixed |
| 3 | 🔴 Critical | Frontend | Email page reported "Dispatched via Gmail" **without any approval** | ✅ Fixed |
| 4 | 🔴 Critical | Integration | Frontend **never talked to the backend** (it called `/api/v1/...` routes with a `{data}` envelope that do not exist) | ✅ Fixed |
| 5 | 🟠 High | Router | Substring matching: "inform" / "platform" → licence agent, "biller" → bills, "email me" → mail | ✅ Fixed |
| 6 | 🟠 High | Router | One intent per message; the voice stub's own sentence ("meetings **and** the electricity bill") lost half the answer | ✅ Fixed |
| 7 | 🟠 High | Approvals | Every repeated request created a **new duplicate approval** (double-payment risk) | ✅ Fixed |
| 8 | 🟠 High | Approvals | Rejecting an already-approved item returned *"Rejected. Nothing was executed."* while status stayed `approved` | ✅ Fixed |
| 9 | 🟠 High | Approvals | Approving a payment never marked the bill paid; dashboard still showed it due | ✅ Fixed |
| 10 | 🟠 High | Features | README promised that sending mail and booking appointments need approval — **neither existed** | ✅ Fixed |
| 11 | 🟠 High | LLM | Gemini "rewrite" could silently change amounts and dates; no verification | ✅ Fixed |
| 12 | 🟠 High | Security | No authentication: anyone reaching the server could approve payments | ✅ Fixed (optional token) |
| 13 | 🟠 High | Frontend | Fake refund escalation: toast said "Follow-up delivered" though nothing was sent | ✅ Fixed |
| 14 | 🟡 Medium | Privacy | Audit log stored the user's full message (Aadhaar, phone numbers) despite the docstring saying it never does | ✅ Fixed |
| 15 | 🟡 Medium | Security | CORS `allow_origins=["*"]` with all methods and headers | ✅ Fixed |
| 16 | 🟡 Medium | Security | No input limits (100 000-char message accepted; unbounded audio upload; any file type) | ✅ Fixed |
| 17 | 🟡 Medium | Data | `meetings_today` counted **all** events, not today's | ✅ Fixed |
| 18 | 🟡 Medium | Docs/behaviour | README test 3 expects "28 Nov"; backend returned `2026-11-28` | ✅ Fixed |
| 19 | 🟡 Medium | Memory | README said the agent "remembers earlier messages"; state held no history (each turn overwrote everything) | ✅ Fixed |
| 20 | 🟡 Medium | Frontend | US persona (Jordan, ConEdison, Delta, $) vs backend's Bhopal shop owner in Rs | ✅ Fixed |
| 21 | 🟡 Medium | Frontend | Calendar: hard-coded "Tuesday, Nov 24", fake "Reschedule", time field ignored, events always saved on 24 Nov | ✅ Fixed |
| 22 | 🟡 Medium | Frontend | Command-palette prompt sent **twice** under React StrictMode (effect without guard / stale `handleSend`) | ✅ Fixed |
| 23 | 🟡 Medium | Concurrency | Approval counter and log were global lists with no locking | ✅ Fixed |
| 24 | 🟡 Medium | Quality | **No tests at all** | ✅ 81 tests |
| 25 | 🟢 Low | Frontend | 47 oxlint warnings (unused imports/vars, hooks dependency and use-before-init) | ✅ Fixed |
| 26 | 🟢 Low | Repo | `frontend/dist/` build output committed although listed in `.gitignore` | ✅ Untracked |
| 27 | 🟢 Low | Repo | `.gitignore` had duplicate entries and a dangling `# Build files` | ✅ Fixed |
| 28 | 🟢 Low | Repo | `requirements.txt` fully unpinned | ✅ Ranges pinned + dev file |
| 29 | 🟢 Low | Frontend | `localStorage` access could throw (private mode) and crash the app; external avatar photo | ✅ Fixed |
| 30 | 🟢 Low | Ops | No CI, no Docker, no deploy config, `.env.example` had one variable | ✅ Added |

---

## Details

### 1 · 🔴 Wrong bill in payment approvals
**Evidence** (`finance_agent.py`, original):
```python
if "pay" in message:
    approval_id = create_approval(action="pay electricity bill", amount="Rs 1240", ...)
```
Smoke test: `"pay the internet bill"` → `APR-2: pay electricity bill Rs 1240`; `"Payment of supplier"` → same. Approving would have "paid" the wrong bill.
**Fix:** `finance_agent.match_bills()` resolves the bill from keywords (`bijli`, `internet`, `supplier`, …), then the previous turn's bill (`"pay it"`), then the only unpaid bill; otherwise it **asks**. Several bills → one at a time. Paid bills → refused. Each approval stores `target_id` and executes only on that bill. Tests: `test_pay_creates_approval_for_the_right_bill`, `test_supplier_payment_is_not_the_electricity_bill`, `test_ambiguous_payment_asks_which_bill`.

### 2 · 🔴 "1-Click Pay" bypassed approvals
**Evidence** (`BillsRefundsPage.tsx`): the button only showed a toast `Authorized $135.20 to ${bill.merchant}` — no approval, wrong amount for every other bill.
**Fix:** "Prepare payment" calls `requestBillPayment()` → `POST /bills/{id}/pay` → pending approval, then navigates to Approvals.

### 3 · 🔴 Mail "sent" without approval
**Evidence:** `sendEmailReply()` set `replyStatus: 'sent'` and logged "queued via Google Workspace API".
**Fix:** `requestEmailReply()` → `POST /mails/{id}/reply` → pending `send_mail` approval; UI shows "Awaiting approval"; status becomes `sent` only after approval.

### 4 · 🔴 Frontend not connected to backend
**Evidence:** `HttpApiService` used `/api/v1/assistant/chat`, `/financials/bills`, … and read `payload.data`. The backend exposes `/chat`, `/dashboard/summary` and returns plain JSON. With `VITE_USE_BACKEND=true` every call failed.
**Fix:** new `BackendApiService` with typed mappers for every backend shape, a Vite dev proxy (`/api` → `127.0.0.1:8000`), new backend read endpoints (`/mails`, `/events`, `/bills`, `/refunds`, `/government-form`, `/approvals`), and mock fallback only for features the backend doesn't have (profile, settings).

### 5 · 🟠 Substring router
**Evidence:** `"form" in text` matched *inform*, *platform*; `"bill" in text` matched *biller*.
**Fix:** `backend/agents/intents.py` — word-boundary regex for Latin keywords, substring only for Devanagari, Hindi/Hinglish vocabulary added. Regression tests included.

### 6 · 🟠 Single intent only
**Evidence:** an `if/elif` chain. The STT stub returns *"Please tell me about today's meetings and the electricity bill."* — only the calendar part was answered.
**Fix:** `detect_intents()` returns a list; LangGraph conditional edge fans out to several agents in parallel; approval ids merge through a reducer.

### 7–9 · 🟠 Approval engine
**Evidence:** `APR-1`, `APR-2`, `APR-3` created for repeated requests; `POST /reject` on an approved item answered "Rejected. Nothing was executed." with `status: approved`; `bills` never changed after approval.
**Fix:** one pending approval per `(kind, target)`; `ApprovalAlreadyDecided` → HTTP **409** with the current state; `_execute()` really updates the store (`mark_bill_paid`, `mark_mail_replied`, `add_event`); `failed` state for execution errors; `RLock` around all mutations.

### 10 · 🟠 Promised features missing
**Fix:** email agent drafts replies (*"reply to the customer that …"*) and asks when recipient or content is missing; calendar agent parses day/time (`today`, `tomorrow`, `27 Nov`, `3 pm`, `15:00`), checks clashes, asks when missing; both create approvals. REST equivalents for the UI.

### 11 · 🟠 LLM could change numbers
**Fix:** `integrations/llm.py::preserves_facts()` — the rewrite must contain every number and approval id of the template, otherwise it is discarded. Timeout + 1 retry; list-shaped content supported; Hindi output (`language: "hi"`).

### 12, 15, 16 · Security
**Fix:** optional `API_TOKEN` bearer auth (constant-time compare; `/` and `/health` stay public); CORS from `CORS_ORIGINS`, only `GET`/`POST`; `MAX_MESSAGE_CHARS` (413), `user_id` regex (422), `language` enum, audio type whitelist (415), size cap (413), empty file (400).

### 13 · Fake refund escalation
**Fix:** "Draft follow-up" opens the draft from `POST /refunds/{id}/draft` with a Copy button; it states clearly that nothing is sent.

### 14 · Private data in audit log
**Fix:** `audit.redact()` masks 8+ digit runs (keeps last 4), replaces e-mail addresses, truncates; log is a bounded `deque`; entries carry `id`, `actor`, UTC timestamps. Test: `1234 5678 9012` never appears.

### 17–19 · Data correctness & memory
**Fix:** "today" is configurable (`DEMO_TODAY`, matches sample data); `meetings_today` filters by date; dates rendered as `28 Nov 2026` with "in 3 days"; state now has a capped `history` and `last_bill_id`, enabling *"ok pay it"*; memory is per `user_id` (tested).

### 20–22 · Frontend content & behaviour
**Fix:** mock data rewritten to mirror `sample_data.py` exactly (same mails, events, bills, refund, licence) in ₹ with `en-IN` formatting and IST; dashboard insights/priorities derived from data instead of hard-coded; calendar rewritten (date/time/duration form, grouping by day, real clash banner); StrictMode double-send guarded.

### 24 · Tests
`tests/` — 81 tests: intents (23), approvals (12), API (9), LLM guard (5), and the README's **30-case evaluation plan** as code (+2 cross-cutting). All pass.

### 25–30 · Hygiene & ops
Lint warnings removed; `frontend/dist` untracked; clean `.gitignore`; version ranges in `requirements.txt` + `requirements-dev.txt`; `pyproject.toml` with ruff/pytest config; safe storage wrapper; initials avatar; GitHub Actions CI, Dockerfile, `render.yaml`, Vercel/Netlify SPA config; full `.env.example` for both apps.

## Known limits (honest list)
- Data is in memory and resets on restart; LangGraph `MemorySaver` likewise.
- Voice endpoints are stubs; payments, mail and bookings are simulated.
- Token auth is a single shared secret — fine for a demo, not multi-user production.
- No rate limiting yet.
