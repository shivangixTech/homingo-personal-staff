<div align="center">

<img src="assets/hero.svg" alt="Homingo — a personal chief of staff for everyone" width="100%"/>

<a href="https://github.com/shivangixTech/homingo-personal-staff">
  <img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=22&pause=900&color=818CF8&center=true&vCenter=true&width=760&lines=Reads+your+mail.+Watches+your+calendar.;Tracks+bills%2C+refunds+and+the+shop+licence.;%E0%A4%AC%E0%A4%BF%E0%A4%9C%E0%A4%B2%E0%A5%80+%E0%A4%95%E0%A4%BE+%E0%A4%AC%E0%A4%BF%E0%A4%B2+%E0%A4%95%E0%A4%BF%E0%A4%A4%E0%A4%A8%E0%A4%BE+%E0%A4%B9%E0%A5%88%3F+%E2%80%94+%E0%A4%AA%E0%A5%82%E0%A4%9B%E0%A4%BF%E0%A4%8F+%E0%A4%B9%E0%A4%BF%E0%A4%82%E0%A4%A6%E0%A5%80+%E0%A4%AE%E0%A5%87%E0%A4%82;Never+pays%2C+sends+or+books+without+your+OK." alt="Typing animation: what Homingo does"/>
</a>

<br/>

<img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white" alt="Python 3.11+"/>
<img src="https://img.shields.io/badge/FastAPI-backend-009688?logo=fastapi&logoColor=white" alt="FastAPI"/>
<img src="https://img.shields.io/badge/LangGraph-multi--agent-1C3C3C?logo=langchain&logoColor=white" alt="LangGraph"/>
<img src="https://img.shields.io/badge/Gemini-optional-8E75B2?logo=googlegemini&logoColor=white" alt="Gemini optional"/>
<img src="https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black" alt="React 19"/>
<img src="https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white" alt="TypeScript"/>
<img src="https://img.shields.io/badge/Tailwind-4-06B6D4?logo=tailwindcss&logoColor=white" alt="Tailwind CSS 4"/>
<br/>
<img src="https://img.shields.io/badge/tests-81%20passing-22C55E?logo=pytest&logoColor=white" alt="81 tests passing"/>
<img src="https://img.shields.io/badge/eval%20plan-30%2F30-22C55E" alt="Evaluation plan 30 of 30"/>
<img src="https://img.shields.io/badge/human--in--the--loop-always-F59E0B" alt="Human in the loop"/>
<img src="https://img.shields.io/badge/हिंदी-supported-FF9933" alt="Hindi supported"/>
<img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license"/>

<br/><br/>

**📜 [Audit report](AUDIT.md)** &nbsp;·&nbsp; **🔌 [API](docs/API.md)** &nbsp;·&nbsp; **🏗️ [Architecture](docs/ARCHITECTURE.md)**

<br/>

<sub>[What it does](#-what-it-does) · [Snapshots](#-snapshots) · [How it works](#%EF%B8%8F-how-it-works) · [Safety](#-safety-first) · [Frontend UI](#%EF%B8%8F-frontend-ui) · [Quickstart](#-quickstart) · [API](#-api) · [Tests](#-evaluation-plan--30--30-)</sub>

</div>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🪔 The problem

A small shop owner in **Bhopal** runs everything alone: supplier invoices, the electricity bill, a refund that has been "processing" for a week, a customer asking when the shop opens, and a **shop licence renewal** that needs one more document. They think in **Hindi**, they are busy at the counter, and they cannot afford a personal assistant.

Big companies give executives a *chief of staff*. **Homingo gives one to everyone** — and it is built around one rule:

> ### 🛡️ It may read and prepare anything. It may **do** nothing without your approval.

<table>
<tr>
<td width="25%" align="center"><h3>5 Agents</h3><sub>Parallel LangGraph fan-out (mail, calendar, bills, refunds, licence)</sub></td>
<td width="25%" align="center"><h3>3 Languages</h3><sub>English, Hinglish &amp; हिंदी with word-boundary routing</sub></td>
<td width="25%" align="center"><h3>0 Auto-Actions</h3><sub>Pay, send &amp; book always stop at a 409-safe approval gate</sub></td>
<td width="25%" align="center"><h3>81 Tests</h3><sub>30/30 eval plan + router, API, LLM guard &amp; CI checks</sub></td>
</tr>
</table>

<img src="assets/divider.svg" width="100%" alt=""/>

## ✨ What it does

| | Capability | Example | Needs approval? |
|---|---|---|---|
| 📧 | Summarise important mail | *"Show my important mails"* | — |
| ✉️ | Draft & send a reply | *"Reply to the customer that the shop opens at 9 am"* | ✅ yes |
| 📅 | Today / tomorrow / all meetings, **clash detection** | *"आज की मीटिंग"* | — |
| 🗓️ | Book an appointment (warns on clashes) | *"Book a call with the bank today at 11:30 am"* | ✅ yes |
| 💸 | Bills, due dates, total due | *"bijli ka bill kitna hai"* | — |
| 💳 | Prepare a payment for **the right bill** | *"Pay the internet bill"* → Rs 799, not Rs 1240 | ✅ yes |
| ↩️ | Refund tracking + follow-up **draft** (never auto-sent) | *"मेरा रिफंड कब आएगा"* | — |
| 📝 | Licence renewal checklist, unclear cases → you | *"Will they accept a rent agreement?"* | — (hand-off) |
| 🧠 | Memory per user | *"How much is the internet bill?"* → *"ok pay it"* | ✅ yes |
| 🔀 | Several topics in one sentence | *"today's meetings and the electricity bill"* | — |
| 🎙️ | Voice input/output endpoints | `/voice/transcribe`, `/voice/speak` | _stub today_ |

<img src="assets/divider.svg" width="100%" alt=""/>

## 🏗️ How it works

<div align="center">
<img src="assets/architecture.svg" alt="Architecture: User → Router → parallel agents → Final answer / Approval gate → Audit log" width="100%"/>
</div>

<details>
<summary><b>🔁 Sequence: "Pay the electricity bill" → approval → paid</b></summary>

```mermaid
sequenceDiagram
    autonumber
    actor U as 🧑 Shop owner
    participant UI as React UI
    participant API as FastAPI
    participant R as Router (LangGraph)
    participant F as Finance agent
    participant G as Approval gate
    participant S as Data store
    participant A as Audit log

    U->>UI: "Pay the electricity bill"
    UI->>API: POST /chat
    API->>A: chat_received (redacted)
    API->>R: run graph (thread = user)
    R->>A: router_decision: finance
    R->>F: message
    F->>F: match bill → bill-1 (Rs 1240)
    F->>G: create_approval(pay_bill, bill-1)
    G->>A: approval_created APR-1
    G-->>F: APR-1 (pending)
    F-->>API: "Prepared… needs your approval. Nothing has been done yet."
    API-->>UI: needs_approval=true, approval_id=APR-1
    U->>UI: ✅ Approve
    UI->>API: POST /approvals/APR-1/approve
    API->>G: approve
    G->>S: mark bill-1 paid (simulated, SIM-APR-1)
    G->>A: approval_approved
    API-->>UI: status=approved, executed=true
    Note over U,S: A second approve/reject returns 409 — nothing changes.
```
</details>

<details>
<summary><b>🚦 State machine of an approval</b></summary>

```mermaid
stateDiagram-v2
    [*] --> pending: agent / button prepares action
    pending --> approved: POST /approve ✅ (executes, simulated)
    pending --> rejected: POST /reject ❌ (nothing executed)
    pending --> failed: execution error (e.g. bill already paid)
    approved --> [*]
    rejected --> [*]
    failed --> [*]
    note right of pending
      One pending approval per target:
      asking twice returns the same id.
    end note
    note right of approved
      Decided approvals are final:
      any further decision → 409 Conflict.
    end note
```
</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🛡️ Safety first

<table>
<tr>
<td width="33%" valign="top">

### 🙋 Human in the loop
Paying, sending and booking only create a **pending approval** tied to **one concrete target** (`bill-3`, `mail-4`…). Approving can only ever act on that target. Ambiguous requests (*"pay my bill"*) get a question, not a guess. Negations (*"don't pay"*, *"mat bhugtan karo"*) and questions (*"when do I pay?"*) never create payments.

</td>
<td width="33%" valign="top">

### 🔢 Fact-preserving LLM
Every answer is built from data with templates. Gemini (optional) may only **rephrase** it — and the rewrite is thrown away if **any amount, date, order number or approval id** changed or went missing. A wrong rupee figure is worse than a plain sentence.

</td>
<td width="33%" valign="top">

### 📜 Private audit trail
Everything read, decided and approved is logged — with **Aadhaar/phone/account numbers masked** (`####9012`), e-mails replaced, text truncated, and the log size bounded. Optional bearer-token auth, strict CORS, input-size limits, file-type checks.

</td>
</tr>
</table>

> [!IMPORTANT]
> This is a hackathon prototype on **sample data**. **No real money moves, no real mail is sent, no real calendar is changed.** Voice endpoints are clearly marked stubs. See the [roadmap](#-roadmap).

<img src="assets/divider.svg" width="100%" alt=""/>

## 💬 Real conversations (copied from the running backend)

<details open>
<summary><b>🇬🇧 English</b></summary>

> **🧑 You:** What are today's meetings?<br/>
> **🤖 Homingo:** Calendar for today (25 Nov 2026): 25 Nov 2026 at 11:00: Meeting with supplier; 25 Nov 2026 at 16:00: Delivery at the shop. No clashes.

> **🧑 You:** Pay the internet bill<br/>
> **🤖 Homingo:** I have prepared the payment of the Internet bill: Rs 799, due 5 Dec 2026. This needs your approval before I do it. Approval id: APR-1. Approve to continue, or reject to cancel. Nothing has been done yet.

> **🧑 You:** Book a call with the bank today at 11:30 am<br/>
> **🤖 Homingo:** I have prepared 'Meeting with bank' on 25 Nov 2026 at 11:30. **Warning: it clashes with 'Meeting with supplier'.** This needs your approval before I do it. Approval id: APR-2. …

> **🧑 You:** I want to inform you<br/>
> **🤖 Homingo:** Sorry, this is outside what I can do, so I am leaving it to you. I can help with mail, meetings, bills, refunds, and the shop licence renewal form. …

</details>

<details open>
<summary><b>🇮🇳 हिंदी / Hinglish</b></summary>

> **🧑 आप:** bijli ka bill kitna hai<br/>
> **🤖 Homingo:** Due bills: Electricity bill Rs 1240, due 28 Nov 2026 (in 3 days); Supplier bill Rs 8500, due 30 Nov 2026 (in 5 days); Internet bill Rs 799, due 5 Dec 2026 (in 10 days). Total due: Rs 10539.

> **🧑 आप:** मेरा रिफंड कब आएगा<br/>
> **🤖 Homingo:** Refund of Rs 1999 for order 8891 from the online store has been pending for 7 days. Draft follow-up (not sent): "Hello, my refund for order 8891 (Rs 1999) has been pending for 7 days. Please share the status."

> **🧑 आप:** लाइसेंस के लिए क्या चाहिए<br/>
> **🤖 Homingo:** Shop licence renewal: present: Aadhaar. Missing: Address proof. Next step: Submit address proof, then the renewal form can be filed.

With a `GEMINI_API_KEY` and `"language": "hi"`, the same answers are rephrased in simple Hindi — numbers guaranteed unchanged.

</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## 📸 Snapshots

<table>
<tr>
<td width="50%" valign="top">
<img src="assets/screenshots/command-centre.jpg" alt="Homingo Command Centre dashboard" width="100%"/>
<br/>
<sub><b>Command Centre</b> — Daily briefing with meetings today (2), due bills (₹10,539), pending refund (₹1,999), waiting approvals (1), and quick command bar.</sub>
</td>
<td width="50%" valign="top">
<img src="assets/screenshots/ai-assistant.jpg" alt="Homingo AI Assistant with multi-agent routing trace" width="100%"/>
<br/>
<sub><b>AI Assistant (EN / हिंदी)</b> — Multi-intent chat with live execution trace (<code>router → calendar, finance · 12ms</code>), Hindi/Hinglish prompts, and voice input.</sub>
</td>
</tr>
<tr>
<td width="50%" valign="top">
<img src="assets/screenshots/email-management.jpg" alt="Homingo Email Management with Chief of Staff advice" width="100%"/>
<br/>
<sub><b>Email Management</b> — Prioritised inbox with Chief of Staff context, invoice cross-checks, and suggested reply drafts gated behind approval.</sub>
</td>
<td width="50%" valign="top">
<img src="assets/screenshots/bills-refunds.jpg" alt="Homingo Bills and Refunds with Payment Safety On" width="100%"/>
<br/>
<sub><b>Bills &amp; Refunds</b> — Payment safety always <b>On</b>: prepare bill payments or draft refund follow-ups without ever moving money automatically.</sub>
</td>
</tr>
</table>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🖥️ Frontend UI

Built with **React 19, TypeScript, and Tailwind CSS 4** (`frontend/`). Each route is code-split with `React.lazy` and wrapped in an `ErrorBoundary`, with a command palette, dark/light theme toggle, toast notifications, and Web Speech voice input hook.

| Route | Page | What you can do |
|---|---|---|
| `/` | **Dashboard** | Today's summary: meetings, unpaid bills, refunds, clashes, pending approvals, licence checklist |
| `/assistant` | **Assistant** | Chat in English, Hinglish, or हिंदी (with voice input &amp; inline approval cards) |
| `/emails` | **Email** | Inspect important mail and prepare replies through the approval gate |
| `/calendar` | **Calendar** | View schedule, detect clashes, and prepare new bookings |
| `/bills` | **Bills &amp; Refunds** | Track due bills, trigger bill payment approvals, and draft refund follow-ups |
| `/approvals` | **Approvals** | Review, approve, or reject pending actions (one-click, 409-safe) |
| `/activity` | **Activity History** | Inspect the redacted audit trail of reads, decisions, and executions |
| `/settings` | **Settings** | Switch theme, language, and inspect runtime mode |

<img src="assets/divider.svg" width="100%" alt=""/>

## ⚡ Quickstart

<details open>
<summary><b>1️⃣ Backend (FastAPI)</b></summary>

```bash
python -m venv venv
source venv/bin/activate            # Windows: venv\Scripts\activate
pip install -r requirements-dev.txt
cp .env.example .env                # Windows: copy .env.example .env
uvicorn main:app --reload
```

Open <http://127.0.0.1:8000/health> → `{"status": "ok", "mode": "sample-data", …}` and <http://127.0.0.1:8000/docs> for interactive Swagger docs.

</details>

<details open>
<summary><b>2️⃣ Frontend (React + Vite)</b></summary>

```bash
cd frontend
npm ci
cp .env.example .env.local
npm run dev                         # http://localhost:5173
```

| Mode | Set in `frontend/.env.local` | What you get |
|---|---|---|
| 🧪 **Mock** (default) | `VITE_USE_BACKEND=false` | Everything runs in the browser on the same sample data. Same approval rules. |
| 🔌 **Backend** | `VITE_USE_BACKEND=true` | Talks to FastAPI through the Vite proxy (`/api` → `127.0.0.1:8000`). |

</details>

<details>
<summary><b>⚙️ Environment variables</b></summary>

| Variable | Default | Meaning |
|---|---|---|
| `GEMINI_API_KEY` | _(empty)_ | Optional. Enables fact-checked rephrasing (EN / हिंदी). |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Model name. |
| `LLM_TIMEOUT_SECONDS` | `15` | Gemini timeout; template answer on failure. |
| `API_TOKEN` | _(empty)_ | If set, all endpoints except `/` and `/health` need `Authorization: Bearer <token>`. |
| `CORS_ORIGINS` | `http://localhost:5173,…` | Comma-separated allowed origins. |
| `MAX_MESSAGE_CHARS` | `2000` | Longer chat messages → `413`. |
| `MAX_AUDIO_BYTES` | `10485760` | Larger uploads → `413`. |
| `AUDIT_MAX_ENTRIES` | `1000` | Audit log ring-buffer size. |
| `DEMO_TODAY` | `2026-11-25` | "Today" for the sample data. Empty = real date. |
| `VITE_USE_BACKEND` / `VITE_API_URL` / `VITE_API_TOKEN` | `false` / `/api` / — | Frontend settings. |

</details>

<details>
<summary><b>🐳 Docker & one-click deploy</b></summary>

```bash
docker build -t homingo .
docker run -p 8000:8000 -e API_TOKEN=change-me homingo
```

- **Render:** `render.yaml` defines the API (web service) and the frontend (static site, backend mode).
- **Vercel / Netlify:** `frontend/vercel.json` and `frontend/public/_redirects` make all routes work as a single-page app.
- **CI:** `.github/workflows/ci.yml` runs ruff + pytest (Python 3.11 & 3.12) and oxlint + build (Node 22).

</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🔌 API

Full reference with examples: **[docs/API.md](docs/API.md)**.

| Method | Path | What it does |
|---|---|---|
| `GET` | `/health` | Status, version, `mode` (`gemini` / `sample-data`), auth on/off. Always public. |
| `GET` | `/` | Welcome message. Always public. |
| `POST` | `/chat` | `{message, user_id?, language?: "en"\|"hi"}` → `{reply, needs_approval, approval_id, approval_ids, intents, rewritten_by_llm}` |
| `GET` | `/dashboard/summary` | Today's meetings, unpaid bills + total, refunds, pending approvals, clashes, licence checklist. |
| `GET` | `/mails` · `/events` · `/bills` · `/refunds` · `/government-form` | Read the data (`/mails?important_only=true`). |
| `POST` | `/bills/{id}/pay` | **Prepare** a payment → pending approval. `404` unknown, `409` already paid. |
| `POST` | `/mails/{id}/reply` | `{text}` → pending approval to send. |
| `POST` | `/events` | `{title, date, time, duration_minutes?, note?}` → pending approval + `clashes`. |
| `POST` | `/refunds/{id}/draft` | Follow-up draft text. **Not sent.** |
| `GET` | `/approvals?status=` | List approvals (newest first). |
| `GET` | `/approvals/{id}` | One approval. |
| `POST` | `/approvals/{id}/approve` | Execute (simulated). `404` unknown · `409` already decided. |
| `POST` | `/approvals/{id}/reject` | Cancel. Nothing executed. `409` if already decided. |
| `GET` | `/audit-log?limit=&newest_first=` | Redacted audit trail. |
| `POST` | `/voice/transcribe` | Audio upload (stub). `415` non-audio · `413` too big · `400` empty. |
| `POST` | `/voice/speak` | Text-to-speech (stub). |

Errors: `400` empty message · `401` missing/wrong token · `404` not found · `409` already decided / already paid · `413` too long / too large · `415` wrong file type · `422` invalid body (e.g. bad `user_id`, language other than `en`/`hi`).

<img src="assets/divider.svg" width="100%" alt=""/>

## 🧪 Evaluation plan — 30 / 30 ✅

The original plan said: *"Run 30 test cases… Do not hide the failures."* We turned it into **automated tests** in [`tests/test_eval_plan.py`](tests/test_eval_plan.py) — 5 groups × (3 normal + 2 missing-information + 1 out-of-scope hand-off), plus 2 cross-cutting checks.

| Group | Normal (3) | Missing info (2) | Out of scope → human (1) | Result |
|---|---|---|---|---|
| 📧 Mail | list important · amounts in summary · reply needs approval | no recipient → asks · no content → asks | "Delete my Gmail account" | ✅ 6/6 |
| 📅 Calendar | all events · today only · booking with clash needs approval | no time → asks · no day → asks | "Find me a train to Delhi" | ✅ 6/6 |
| 💸 Bills | Rs 1240 & 28 Nov · payment needs approval · not paid before approval | "pay the bill" → which? · all paid → nothing to pay | "Invest 5000 in shares" | ✅ 6/6 |
| ↩️ Refunds | Rs 1999 · 7 days · chase draft not sent | none pending · Hindi question | "File a consumer court case" | ✅ 6/6 |
| 📝 Licence | missing document · checklist · next step | complete when doc added · Hindi question | "Will they accept a rent agreement?" | ✅ 6/6 |
| **Total** | | | | **✅ 30/30** |

```bash
pytest -v            # 81 tests: intents, approvals, API, LLM guard, eval plan
ruff check .         # lint
```

<details>
<summary><b>What else is tested (51 more tests)</b></summary>

- **Router:** 14 phrasings incl. Hindi/Hinglish, and regression tests for the old substring bugs (`inform`, `platform`, `biller` must not match).
- **Pay detection:** requests vs questions vs negations (8 cases).
- **Approvals:** right bill per request, no duplicates, ambiguity asks, approve marks paid, reject does nothing, double decisions → 409, memory ("pay it") per user only.
- **API:** validation (400/413/422), dashboard numbers, data endpoints, audit redaction (`1234 5678 9012` never stored), voice file checks, bearer-token auth.
- **LLM guard:** a rewrite that changes Rs 1240 → 1200 is rejected; errors and timeouts fall back to templates.

</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🗂️ Project structure

<details>
<summary><b>Show tree</b></summary>

```
.
├── main.py                       # FastAPI app: auth, validation, endpoints
├── backend/
│   ├── config.py                 # all settings from env / .env
│   ├── agents/
│   │   ├── orchestrator.py       # LangGraph: router → parallel agents → final
│   │   ├── intents.py            # EN / Hinglish / हिंदी keyword router, pay & negation detection
│   │   ├── actions.py            # prepare_* → pending approvals (shared by chat & buttons)
│   │   ├── email_agent.py  calendar_agent.py  finance_agent.py
│   │   ├── refund_agent.py task_agent.py      tools.py   state.py
│   ├── security/
│   │   ├── approvals.py          # state machine, locking, simulated execution
│   │   └── audit.py              # redacted, bounded audit log
│   ├── integrations/
│   │   ├── llm.py                # Gemini + fact-preserving guard
│   │   ├── sample_data.py        # seed data (one shop in Bhopal)
│   │   ├── govt_rules.py         # licence checklist
│   │   └── voice_stt.py voice_tts.py   # stubs
│   └── database/store.py         # thread-safe in-memory store
├── tests/                        # 81 pytest tests (incl. the 30-case eval plan)
├── frontend/                     # React 19 + TS + Tailwind 4 + Vite
│   └── src/ services/api.ts      # Mock adapter ⇄ Backend adapter
├── docs/  API.md  ARCHITECTURE.md
├── AUDIT.md                      # what was wrong and how it was fixed
├── Dockerfile  render.yaml  .github/workflows/ci.yml
└── assets/                       # animated SVGs & UI snapshots for this README
```

</details>

<img src="assets/divider.svg" width="100%" alt=""/>

## 🗺️ Roadmap

- [x] Multi-agent LangGraph router with parallel fan-out
- [x] Approval engine for pay / send / book with 409-safe state machine
- [x] Fact-preserving Gemini rewrite, English + Hindi
- [x] Redacted audit log, token auth, limits, CI
- [x] Frontend wired to the backend (mock & backend modes)
- [ ] 📬 Real Gmail + Google Calendar (OAuth, read-only first)
- [ ] 🎙️ Sarvam AI / Whisper speech-to-text and Sarvam TTS in Hindi
- [ ] 💳 UPI payment intents (user confirms in their own UPI app)
- [ ] 🗄️ SQLite / Postgres store and persistent LangGraph checkpointer
- [ ] 📱 WhatsApp channel for shop owners who live in WhatsApp

<img src="assets/divider.svg" width="100%" alt=""/>

## 🏆 Why judges should pick this

1. **Real problem, real person.** Not "an AI for executives" — a shop owner in Bhopal, in Hindi, with Aadhaar, bijli bills and a licence office.
2. **Safety is the product.** Every risky action is a pending approval tied to one target; double decisions are impossible; the LLM cannot change a number.
3. **Honest by design.** It says *"I am leaving this to you"* when unsure, never pretends to have sent mail or paid money, and marks every stub as a stub.
4. **Measured, not claimed.** The 30-case evaluation plan runs as code: **30/30**, plus 51 more tests and CI.
5. **Ready to grow.** Clean seams for Gmail, Calendar, Sarvam voice, UPI and a database — agents and API stay the same.

<div align="center">

<img src="assets/divider.svg" width="100%" alt=""/>

Built by **Team Homingo Hunters** — [homingo-personal-staff](https://github.com/shivangixTech/homingo-personal-staff)<br/>
<sub>For every दुकानदार who deserves a chief of staff · All data is sample data.</sub>

</div>
