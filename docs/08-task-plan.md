# 08 · Build plan (Friday 11 Dec → Saturday 12 Dec, 9:00 AM)

All times are Pakistan time (PKT). The build started around 10 AM Friday. Submissions close at **9:00 AM Saturday, sharp**. That leaves roughly 20 working hours. Plan for sleep in shifts, not all at once.

**The goal is a stable vertical slice:** speak or type → proposals → approve → ledger and balance update → reminder. Breadth comes after that.

## Workstreams

Each workstream has one owner. For a team of fewer than 4, merge D into C and B. **One person (the integrator, usually D) owns `main` and runs the full flow every few hours.**

### A · Backend ledger (FastAPI + Postgres)
Owns: `backend/app/{models,db,api/customers,api/transactions,api/reports,services/ledger_service,services/audit_service}`, migrations, seed.

| # | Task | Done when |
|---|---|---|
| A1 | FastAPI skeleton, config, DB session, Alembic, schema from [03](03-database.md) | `alembic upgrade head` works on a clean DB |
| A2 | Seed script per [demo-data.md](demo-data.md) | `seed --reset` prints balances |
| A3 | Customers CRUD + search + computed balance | `/customers?q=ali` returns both Alis |
| A4 | `POST /transactions` with idempotency + `TXN_POSTED` event in one DB txn | double POST posts once (test) |
| A5 | Ledger with running balance, `/adjust` | invariants 1, 4 from [03](03-database.md) pass |
| A6 | `/dashboard/summary`, `/reports/outstanding`, `/audit` | numbers match the seed table |
| A7 | Statement endpoint | statement total = ledger total (test) |
| A8 | `approve()` / `reject()` services used by B and D | idempotent, atomic |

### B · AI extraction (Bedrock)
Owns: `services/ai_extractor.py`, `services/matcher.py`, `services/numbers.py`, `schemas/ai.py`, `api/interpret.py`, golden tests.

| # | Task | Done when |
|---|---|---|
| B1 | Bedrock smoke test from the backend (`converse`) | prints a reply from Python |
| B2 | Tool-use call with the schema from [05](05-ai-extraction.md), pydantic validation, one retry | G1, G2 return valid objects |
| B3 | `numbers.py` Roman Urdu number parser (sau, hazaar, lakh, dhai, saadhe, sawa, paune) | unit tests pass |
| B4 | `matcher.py` rules table | two Alis → AMBIGUOUS; "sana baji" → Sana Tariq |
| B5 | `/interpret` + `pending_proposals` + `PATCH /proposals/{id}` | full response shape from [04](04-api.md) |
| B6 | Golden tests G1–G14 | ≥ 12/14 pass; failures documented |
| B7 | Reminder draft prompt + balance-string check + template fallback | draft always contains the correct balance |

### C · Frontend (React + Tailwind)
Owns: `frontend/`.

| # | Task | Done when |
|---|---|---|
| C1 | Vite + Tailwind + router + `api.ts` + `DemoBadge` | app shell with 5 routes |
| C2 | Customers list + search + create | works against A3 |
| C3 | Customer ledger page with running balance + Adjust dialog | matches API |
| C4 | Entry page: textarea → `/interpret` → `ProposalCard`s with `CustomerPicker`, edit, approve, reject, "Ledger has not changed yet" banner | G3 flow works end to end |
| C5 | Dashboard tiles + top balances + recent activity | numbers from `/dashboard/summary` |
| C6 | `Recorder` (MediaRecorder) → `/stt` → editable transcript | voice to proposal on the demo laptop |
| C7 | Reminder screen: draft, edit, "Open in WhatsApp" | wa.me opens with the text |
| C8 | Statement print view, audit page | printable |
| C9 | Polish: mobile layout, Roman Urdu hints, loading/error states, AI-down → manual entry | looks good on a phone |

### D · Voice, WhatsApp, deploy, demo (integrator)
Owns: `services/stt.py`, `services/storage.py`, `services/whatsapp.py`, `api/stt.py`, `api/webhooks.py`, deployment, video, submission.

| # | Task | Done when |
|---|---|---|
| D1 | AWS account setup: IAM, Bedrock access, S3 bucket, budget alert | B1 unblocked within the first hour |
| D2 | `stt.py` with faster-whisper + S3 upload; `/stt` | 10 s Roman Urdu clip → sensible text |
| D3 | Record 10 test voice notes (different speakers, noise, the hard cases) and save the transcripts | used for B6 and demo rehearsal |
| D4 | **Stretch:** Twilio sandbox + webhook + approve card + "1"/"2" handling | voice note → approved entry from the phone |
| D5 | Deploy (laptop + ngrok, or EC2) | full demo runs on the target setup |
| D6 | Demo video, README polish, submission form | see [10](10-submission-checklist.md) |

## Timeline

| When (PKT) | Milestone | Who |
|---|---|---|
| Fri 13:00–14:00 | Everyone reads docs, sets up env; D1 done; A1 merged | all |
| Fri 14:00–17:00 | A2–A4, B1–B3, C1–C2, D2 | parallel |
| **Fri 17:00** | **Checkpoint 1: manual ledger works end to end (no AI)**: create customer, add credit/payment, see balance | integrator |
| Fri 17:00–21:00 | A5–A6, B4–B5, C3–C4, D3 | parallel |
| **Fri 21:00** | **Checkpoint 2: text → proposals → approve → balance (G1–G4)** | integrator |
| Fri 21:00–00:00 | A7–A8, B6–B7, C5–C7, D4 (stretch) | parallel |
| **Sat 00:00** | **Checkpoint 3: feature freeze for P0+P1.** Voice in web works, reminders work | integrator |
| Sat 00:00–02:00 | Bug fixing, C8–C9, D4 continues | |
| **Sat 02:00** | **Go/no-go on WhatsApp for the live demo** (see [06](06-voice-and-whatsapp.md)) | team |
| Sat 02:00–05:00 | Deploy (D5), rehearse the demo script twice, fix only demo-blocking bugs | |
| Sat 05:00–07:00 | Record demo video, write submission description, final README | D + one more |
| **Sat 08:00** | **Submit the Google Form.** Do not wait for 8:59 | D |
| Sat 08:00–10:00 | Rest, rehearse the 3-minute pitch and Q&A ([11](11-pitch-and-qa.md)) | presenter |

## Working agreements

- Branch names: `a/customers-crud`, `b/matcher`, etc. Small PRs into `main`, and the integrator merges.
- `main` must always start: `alembic upgrade head && seed --reset && uvicorn` plus `npm run dev`.
- Change an API shape? Update [04-api.md](04-api.md) in the same PR and ping the frontend owner.
- Do not touch another workstream's files without asking in the group.
- If you are blocked for more than 30 minutes, say so in the group chat.
- After feature freeze, only fix what breaks the demo script.
