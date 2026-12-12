# UdhaarOS

**Udhaar ka hisaab, ek voice note mein.**

UdhaarOS is a voice-first credit ledger (khata) for kiryana stores and small Pakistani shops. The shopkeeper speaks naturally in Urdu, Roman Urdu or English, for example *"Ali ne 500 diye aur Ahmed ne 1200 ka saman udhaar liya"*. AI turns that into transaction proposals. The shopkeeper approves them, and only then does the backend write the ledger and calculate balances.

> Built for **AWSome Build Hackathon 1.0** (AWS Student Builder Group, GIKI), theme **"Karobar, Redefined"**.
> Submissions close **9:00 AM, Saturday 12 December 2026**.

> 🔗 **Live demo: https://32-202-59-136.sslip.io** (Amazon EC2 + Amazon Bedrock + Amazon S3, demo data only). Allow microphone access to try a voice note.

> ⚠️ **All data in this repository is made up.** Every shop, customer, phone number and amount is fictional and labelled `DEMO DATA`. No real person's information is used anywhere.

---

## The problem

Most kiryana shops sell on credit (udhaar) and keep the record in a paper notebook. Entries are written in a hurry while serving customers, partial payments get missed, and disputes ("maine to 500 diye the!") are hard to settle because nobody can show the history. Khata apps exist, but they make the owner stop and type into forms with a customer picker, an amount field and a type toggle. During a rush, the notebook wins.

## What UdhaarOS does

1. **Speak or forward a voice note.** The owner sends a WhatsApp voice note (stretch goal) or records or types in the web app.
2. **AI proposes, it does not write.** Amazon Bedrock turns the transcript into structured proposals: who, credit or payment, how much.
3. **The owner approves.** Each proposal shows up as an approve card. Nothing touches the ledger until a person approves it.
4. **The backend does the accounting.** Plain code validates, matches the customer, posts the entry and computes the balance. The AI never does arithmetic.
5. **Reminders the owner sends.** UdhaarOS drafts a polite Roman Urdu payment reminder. The owner reads it and sends it themselves.

## Who it is for

| User | Need |
|---|---|
| Shop owner | Record udhaar and payments in seconds, know what is outstanding and who to remind |
| Staff at the counter | Record entries without doing mental arithmetic |
| Customer (indirect) | Receive a clear statement or a polite reminder when the owner chooses to send one |

## Hackathon tracks

- **Orders & Operations**: the daily credit ledger and dashboard.
- **Customers**: owner-approved payment reminders and statements in Roman Urdu.

## How it differs from CreditBook, Easy Khata and Udhaar Book

Those apps digitise the notebook, but you still type every entry into a form. UdhaarOS removes the form. One voice note can hold several transactions, a self-correction ("nahi, 1200 nahi 1500"), and customers with the same name, and it still ends up as clean, auditable ledger entries after one approval tap. See [docs/11-pitch-and-qa.md](docs/11-pitch-and-qa.md) for more on this.

<p align="center">
  <img src="docs/screenshots/dashboard.webp" alt="UdhaarOS overview: speak button, stat row, 14-day chart, recent activity, who owes most (DEMO DATA)" width="72%" />
  <img src="docs/screenshots/mobile-entry.webp" alt="UdhaarOS overview on a phone" width="22%" />
</p>
<p align="center">
  <img src="docs/screenshots/approve-cards.webp" alt="Approve cards: two Alis need a choice, the 1200 to 1500 correction is caught (DEMO DATA)" width="72%" />
</p>
<p align="center"><sub>Screenshots use the fictional seed data. The approve-card screenshot was taken in a dev sandbox with a stubbed model response, not live Bedrock output.</sub></p>

---

## Team quickstart

New to the project? Read these in order (about 30 minutes):

1. [docs/01-product-spec.md](docs/01-product-spec.md): what we are building and what we are **not** building
2. [docs/02-architecture.md](docs/02-architecture.md): how the pieces fit
3. [docs/08-task-plan.md](docs/08-task-plan.md): pick your workstream
4. [docs/07-setup.md](docs/07-setup.md): get it running locally

Then go to the doc for your workstream:

| Workstream | Read |
|---|---|
| Backend (FastAPI + Postgres) | [03-database.md](docs/03-database.md), [04-api.md](docs/04-api.md) |
| AI / Bedrock | [05-ai-extraction.md](docs/05-ai-extraction.md) |
| Voice + WhatsApp | [06-voice-and-whatsapp.md](docs/06-voice-and-whatsapp.md) |
| Frontend (React) | [01-product-spec.md](docs/01-product-spec.md) screens section, [04-api.md](docs/04-api.md) |
| Demo, pitch, submission | [09-demo-script-and-tests.md](docs/09-demo-script-and-tests.md), [10-submission-checklist.md](docs/10-submission-checklist.md), [11-pitch-and-qa.md](docs/11-pitch-and-qa.md) |

### All docs

| Doc | Contents |
|---|---|
| [01-product-spec.md](docs/01-product-spec.md) | Problem, users, MVP scope and priorities, screens, business rules |
| [02-architecture.md](docs/02-architecture.md) | Stack, components, request flows, AWS usage, repo layout |
| [03-database.md](docs/03-database.md) | Postgres schema (SQL), constraints, balance query |
| [04-api.md](docs/04-api.md) | REST API contract with request and response examples |
| [05-ai-extraction.md](docs/05-ai-extraction.md) | Bedrock prompt, JSON contract, validation and customer matching rules |
| [06-voice-and-whatsapp.md](docs/06-voice-and-whatsapp.md) | Speech-to-text choice, WhatsApp voice-note flow, approve cards, reminders |
| [07-setup.md](docs/07-setup.md) | Local setup, environment variables, AWS Bedrock and S3 setup |
| [08-task-plan.md](docs/08-task-plan.md) | Two-day plan split into parallel workstreams |
| [09-demo-script-and-tests.md](docs/09-demo-script-and-tests.md) | Live demo script, hard test inputs, acceptance tests |
| [10-submission-checklist.md](docs/10-submission-checklist.md) | Everything the hackathon rules require, ticked off |
| [11-pitch-and-qa.md](docs/11-pitch-and-qa.md) | 3-minute pitch and answers to likely judge questions |
| [12-submission.md](docs/12-submission.md) | Final Google Form answers: short and long description, AWS services |
| [13-demo-video-script.md](docs/13-demo-video-script.md) | 2:45 demo video script with timings and voiceover |
| [14-architecture-diagram.md](docs/14-architecture-diagram.md) | Architecture diagram and where each AWS service is used |
| [15-go-live-checklist.md](docs/15-go-live-checklist.md) | Exact commands: Bedrock, S3, IAM user, `.env`, tests, Whisper and mic check |
| [demo-data.md](docs/demo-data.md) | The fictional demo shop and customers to seed |

## Stack at a glance

![UdhaarOS architecture](docs/architecture.png)

React + Tailwind · FastAPI (Python) · PostgreSQL · **Amazon Bedrock** (extraction and reminder drafts) · **Amazon S3** (voice notes) · **Amazon EC2** (optional hosting) · Whisper (Urdu speech-to-text) · Twilio WhatsApp Sandbox (stretch)

## Run it (about 5 minutes)

Prerequisites: Python 3.11+, Node 20+, Postgres 16 (or Docker), ffmpeg for voice.

```bash
cp .env.example .env                       # fill BEDROCK_MODEL_ID / S3_BUCKET / AWS_PROFILE for the AI parts
docker run -d --name udhaar-db -p 5432:5432 -e POSTGRES_USER=udhaar -e POSTGRES_PASSWORD=udhaar -e POSTGRES_DB=udhaaros postgres:16

cd backend && python -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt
alembic upgrade head && python -m scripts.seed --reset   # prints the demo balance table
uvicorn app.main:app --reload --port 8000                # API docs: http://localhost:8000/docs

cd ../frontend && npm install && npm run dev               # http://localhost:5173 (proxies /api to :8000)
```

Single-container alternative (also the EC2 path): `docker compose up --build` serves the built app and API on http://localhost:8000. See [deploy/](deploy/) for the EC2 script, Caddy HTTPS, the least-privilege IAM policy and the S3 7-day lifecycle rule.

Check Bedrock from the backend's own config: `python -m scripts.smoke_bedrock`.

### Tests

```bash
cd backend
pytest -m "not bedrock"   # 91 tests, no AWS needed: ledger invariants, idempotency, matcher, number parser, proposal rules
pytest -m bedrock         # golden cases G1–G14 against the real Bedrock model (needs BEDROCK_MODEL_ID)
```

Tests use a separate `udhaaros_test` database (`createdb udhaaros_test`, or set `TEST_DATABASE_URL`).

## What's real vs. what's next

| Built and working | Notes |
|---|---|
| Customer directory, search (name, alias, phone, Urdu script), create, edit | Duplicate names show the phone suffix |
| Manual credit / payment entry with idempotency keys | Works with AI off |
| Ledger with running balance, adjustments with reasons, printable statement | Balance is SQL over approved rows, never stored |
| `/interpret` with Amazon Bedrock (Converse + forced tool use), schema validation, one retry | `AI_UNAVAILABLE` → UI points to manual entry |
| Groq as a fallback AI: used only if Bedrock errors, is throttled or denies access; the UI and audit log show which provider answered | Set `GROQ_API_KEY`; `AI_PRIMARY=groq` flips the order |
| Deterministic checks after the model: Roman Urdu / Urdu number parser (`AMOUNT_NOT_IN_TEXT`), self-correction check, matcher that never guesses between two Alis | |
| Approve cards: pick customer, choose credit/payment, edit, drop, approve one or all valid; approval is atomic and idempotent | |
| Web voice: record (live waveform) → S3 → Whisper → editable transcript | Needs `faster-whisper` + ffmpeg on the server, and the Whisper weights (downloaded from huggingface.co on first use) |
| Browser speech recognition (Chrome) as live captions and as a fallback when server speech-to-text is unavailable | Urdu (`ur-PK`) or English |
| "Bilal ka kitna udhaar baqi hai?" answered from the ledger by SQL, never by the model | `POST /ask` |
| Reminders: Bedrock draft, exact-balance check, template fallback, owner opens `wa.me` and sends | Nothing is sent automatically |
| Dashboard, outstanding report, audit log | |
| WhatsApp voice-note webhook (Twilio sandbox): signature check, owner-only, approve card, "1"/"2" replies | Built; needs Twilio credentials and ngrok/EC2 to try live |

Next: login and a staff role with owner-only approval, statements sent over WhatsApp, supplier balances, offline entry.

## Ground rules for everyone

- **The ledger must work without AI.** Manual entry is P0. If Bedrock is down, the shop still works.
- **AI proposes, people approve, code calculates.** No model output is ever written straight to `transactions`.
- **Never overwrite money.** Corrections are new entries with a reason.
- **Money is an integer number of rupees.** No floats.
- **No secrets in git.** Use `.env` (it is git-ignored). Copy from `.env.example`.
- **Only fake data.** Use the seed in [docs/demo-data.md](docs/demo-data.md). Label it `DEMO DATA` in the UI.
- **Work on a branch, open a PR into `main`, and keep `main` runnable.** Merge small and often. Integration time at the end is where hackathons die.
