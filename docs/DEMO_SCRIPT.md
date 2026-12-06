# 🎬 3-minute demo script

**Setup (before judges arrive):** `uvicorn main:app` and `cd frontend && VITE_USE_BACKEND=true npm run dev`. Open the dashboard. Optional: a second tab on `/docs`.

| Time | Say | Do |
|---|---|---|
| 0:00 | "Meet a shop owner in Bhopal. Supplier bills, bijli bill, a stuck refund, a licence renewal — and no assistant. Homingo is a chief of staff for them, with one rule: it never acts without approval." | Show dashboard: meetings today, ₹ total due, alerts. |
| 0:30 | "It understands Hindi and Hinglish." | Type **bijli ka bill kitna hai** → amounts and due dates. |
| 0:50 | "Several topics at once." | Type **today's meetings and the electricity bill** → both answered. |
| 1:10 | "Now an action. The old version paid the wrong bill — watch." | Type **Pay the internet bill** → Rs 799, APR id, "Nothing has been done yet." |
| 1:30 | "It remembers context and refuses to double-pay." | Type **ok pay it** → same APR id, no duplicate. |
| 1:45 | "I approve." | Approvals page → Approve → Bills page shows *Paid (simulated)*. Approve again in `/docs` → **409**. |
| 2:10 | "It knows its limits." | Type **Will they accept a rent agreement as address proof?** → hands off to you. Type **Find me a train to Delhi** → "leaving it to you". |
| 2:30 | "Everything is audited — privately." | Activity page: router decisions, approvals; numbers masked. |
| 2:45 | "And it's measured: the README's 30-case evaluation plan runs as code — 30/30, 81 tests, CI." | Show `pytest -v` output or README table. |
| 3:00 | "Homingo: a chief of staff for every दुकानदार." | — |

**Backup:** if the backend fails, the frontend in mock mode (`VITE_USE_BACKEND=false`) shows the same flow with the same rules.
