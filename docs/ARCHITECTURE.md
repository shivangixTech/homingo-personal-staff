# 🏗️ Architecture

![Architecture](../assets/architecture.svg)

## Layers
| Layer | Files | Responsibility |
|---|---|---|
| HTTP | `main.py` | Validation, auth, status codes, CORS, REST endpoints |
| Orchestration | `backend/agents/orchestrator.py`, `state.py` | LangGraph graph: `router → [agents in parallel] → final`; per-user memory via `MemorySaver` |
| Understanding | `backend/agents/intents.py` | Word-boundary keyword router for English, Hinglish and Devanagari; pay / negation / question detection; today/tomorrow |
| Agents | `email_agent.py`, `calendar_agent.py`, `finance_agent.py`, `refund_agent.py`, `task_agent.py` | Read data, build template answers, ask when info is missing, hand off unclear cases |
| Actions | `backend/agents/actions.py` | `prepare_*` helpers shared by chat and buttons — always return a pending approval |
| Safety | `backend/security/approvals.py`, `audit.py` | Approval state machine with locking and simulated execution; redacted bounded audit log |
| Language | `backend/integrations/llm.py` | Optional Gemini rewrite (EN/HI) accepted only if every number/id survives |
| Data | `backend/database/store.py`, `integrations/sample_data.py` | Thread-safe in-memory store seeded from one file |
| Config | `backend/config.py` | All env settings in one frozen dataclass |
| Frontend | `frontend/src/services/api.ts` | One interface, two adapters: in-browser mock (same rules) and backend (typed mappers) |

## Key decisions
1. **Keyword router, not an LLM router.** Deterministic, free, works offline and in Hindi; never fails in a live demo. The graph makes swapping it trivial.
2. **Templates first, LLM second.** Facts come from data. The model may only rephrase, and a guard rejects any rewrite that loses a number.
3. **Approvals are tied to one target.** `(kind, target_id)` is unique while pending, so asking twice never doubles a payment, and approving cannot act on anything else.
4. **Parallel fan-out with reducers.** Several agents may each add an approval in one turn (`approval_ids` reducer); the router resets per-turn fields, while `history` and `last_bill_id` persist.
5. **Same rules in mock mode.** The demo without a backend never "pays" or "sends" directly either.

## Swapping in real services
| Today | Replace with | Where |
|---|---|---|
| `STORE.mails()` / `events()` | Gmail / Calendar API (read-only OAuth) | `backend/agents/tools.py`, `store.py` |
| `_execute()` simulation | UPI intent / Gmail send / Calendar insert | `backend/security/approvals.py` |
| STT/TTS stubs | Sarvam AI / Whisper, Sarvam TTS | `backend/integrations/voice_*.py` |
| In-memory store, `MemorySaver` | SQLite/Postgres, `SqliteSaver` | `store.py`, `orchestrator.py` |
