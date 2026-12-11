# 02 · Architecture

## Stack

| Layer | Choice | Responsibility |
|---|---|---|
| Frontend | React (Vite) + Tailwind CSS | Dashboard, customers, ledger, voice/text entry, review cards, reminders |
| Backend | Python 3.11+, FastAPI, SQLAlchemy 2, Alembic | Validation, business rules, matching, balances, audit, reports, webhooks |
| Database | PostgreSQL 16 | Shops, customers, transactions, audit events, proposals, reminders |
| AI extraction | **Amazon Bedrock** (Converse API, tool use for structured JSON) | Turn a transcript into transaction proposals and draft reminder wording |
| Speech-to-text | Whisper via `faster-whisper` on the backend | Urdu / Roman Urdu / English audio to text |
| Audio storage | **Amazon S3** | Store uploaded and WhatsApp voice notes; short-lived pre-signed URLs |
| WhatsApp (stretch) | Twilio WhatsApp Sandbox | Receive voice notes, send approve cards, send owner-approved reminders |
| Hosting | One EC2 instance (or a laptop + ngrok for the demo) | API + built frontend served together |

### Why Whisper and not Amazon Transcribe?

We checked the Amazon Transcribe supported-languages table (December 2026) and **Urdu is not listed**. Whisper handles Urdu and code-mixed speech, runs free on the backend, and accepts WhatsApp's Ogg/Opus voice notes directly. AWS is still used for real work: Bedrock does all the language-to-structure extraction, and S3 holds the audio. Do not claim Transcribe in the pitch.

If Urdu appears in the Transcribe table later, swapping it in is a one-file change (`services/stt.py`).

## Component diagram

```
 Owner (web)                    Owner (WhatsApp, stretch)
     │  text / mic audio              │  voice note
     ▼                                ▼
 React app ──HTTP──► FastAPI ◄── Twilio webhook  POST /webhooks/whatsapp
                        │
        ┌───────────────┼──────────────────────────┐
        ▼               ▼                          ▼
   services/stt.py   services/ai_extractor.py   services/ledger_service.py
   (Whisper)         (Bedrock Converse)          (validation, posting, balances)
        │               │                          │
        ▼               ▼                          ▼
     Amazon S3      Amazon Bedrock            PostgreSQL
   (voice notes)                         (customers, transactions,
                                          proposals, events, reminders)
```

## Main flows

### A. Text or web-voice entry (P0/P1)

1. If voice: `POST /stt` (multipart audio) → upload to S3 → Whisper → returns `{transcript, audio_key}`.
2. The owner edits the transcript if needed.
3. `POST /interpret {text}` →
   1. `ai_extractor` calls Bedrock with the prompt and the **names only** of the shop's customers (no phones).
   2. The response is validated against the JSON schema (pydantic). If invalid: retry once, then return a clear error.
   3. `matcher` resolves each `customer_name` against the DB: exact → normalised → fuzzy. Result: `MATCHED`, `AMBIGUOUS` (candidate list) or `NOT_FOUND`.
   4. Business validation: positive integer amount, under the cap, known type, ADJUSTMENT requires a direction and reason.
   5. A `pending_proposals` row is stored with `parsed_json`, the match results and warnings.
4. The UI shows cards. The owner fixes ambiguous fields.
5. `POST /proposals/{id}/approve {items, idempotency_key}` → in **one DB transaction**: insert approved `transactions`, insert `transaction_events`, mark the proposal `APPROVED`.
6. The UI refreshes the balance from `GET /customers/{id}` (computed by SQL).

### B. WhatsApp voice note (stretch)

1. The owner sends a voice note to the sandbox number.
2. Twilio calls `POST /webhooks/whatsapp` with `MediaUrl0` and `MediaContentType0` (`audio/ogg`).
3. The backend verifies the Twilio signature and checks the sender is the shop owner's number (`OWNER_WHATSAPP`). Any other sender is ignored.
4. Download the media → S3 → Whisper → `/interpret` logic (same code path as A).
5. Reply with an approve card (text), for example:
   ```
   📒 UdhaarOS — 2 entries samjhe:
   1) Ali Raza: PAYMENT Rs 500
   2) Ahmed: CREDIT Rs 1,500 (aapne 1200 ko 1500 kiya)
   Reply "1" sab approve, "2" reject, ya edit karein: https://<host>/p/<proposal_id>
   (DEMO DATA)
   ```
6. If the proposal has ambiguity, **"1" is not offered**. The reply says to open the link and choose the customer.
7. The owner's reply "1" → the same approve service with an idempotency key derived from the Twilio `MessageSid`.

### C. Payment reminder (P1)

1. `POST /customers/{id}/reminders/draft` → the backend computes the balance and last payment date, then Bedrock drafts a short, polite Roman Urdu message from those **given** figures (the model is told not to change numbers; the backend then checks the amount string in the draft equals the computed balance, and falls back to a template if not).
2. The owner edits the draft in the UI.
3. The owner presses "Open in WhatsApp" → `wa.me/<phone>?text=<urlencoded>` opens the owner's own WhatsApp. The owner presses send there. We log `REMINDER_OPENED`.
4. Stretch: "Send via UdhaarOS" posts through Twilio **only after an explicit click**, logged as `REMINDER_SENT` with the actor.

## Repository layout

```
awsome-hackathon/
├── README.md
├── .env.example
├── docs/                         ← you are here
├── backend/
│   ├── pyproject.toml            (or requirements.txt)
│   ├── alembic/                  migrations
│   ├── app/
│   │   ├── main.py               FastAPI app, CORS, routers, serves frontend build
│   │   ├── config.py             pydantic-settings, reads .env
│   │   ├── db.py                 engine, session
│   │   ├── models.py             SQLAlchemy models
│   │   ├── schemas/              pydantic request/response + AI contract
│   │   ├── api/
│   │   │   ├── customers.py
│   │   │   ├── transactions.py
│   │   │   ├── interpret.py      /interpret, /proposals/*
│   │   │   ├── stt.py
│   │   │   ├── reports.py        /dashboard, /reports, /statement
│   │   │   ├── reminders.py
│   │   │   └── webhooks.py       /webhooks/whatsapp (stretch)
│   │   └── services/
│   │       ├── ai_extractor.py   Bedrock call + schema validation
│   │       ├── matcher.py        customer name matching
│   │       ├── ledger_service.py posting, balances, adjustments
│   │       ├── audit_service.py
│   │       ├── stt.py            Whisper wrapper
│   │       ├── storage.py        S3 upload / presign
│   │       └── whatsapp.py       Twilio send + signature check
│   ├── scripts/seed.py           loads docs/demo-data.md data
│   └── tests/
│       ├── test_ledger.py        balance invariants (no AI)
│       ├── test_matcher.py
│       └── test_extraction_cases.py   golden inputs from docs/09
└── frontend/
    ├── package.json
    └── src/
        ├── api.ts
        ├── pages/ Dashboard, Customers, CustomerLedger, Entry, Reminder, Audit
        └── components/ ProposalCard, CustomerPicker, Money, DemoBadge, Recorder
```

## Key design decisions

| Decision | Reason |
|---|---|
| AI never writes the ledger | LLMs can mix up direction ("ko" vs "ne"), names and negation. Approval plus code validation catches this. |
| Integer rupees | No float rounding bugs; PKR shop amounts are whole rupees |
| Balance computed by SQL, not stored | Always reconciles; no drift. Fast enough at demo scale. |
| Append-only transactions | The audit story for judges and for real disputes |
| Customer names only go to Bedrock | Privacy: phones and notes stay in our DB |
| Same `/interpret` path for web and WhatsApp | One thing to test; WhatsApp is just another input |
| No login | Saves hours; one seeded owner user is the actor on every event |
