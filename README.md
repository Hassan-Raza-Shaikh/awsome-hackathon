# UdhaarOS

**Udhaar ka hisaab, ek voice note mein.**

UdhaarOS is a voice-first credit ledger (khata) for kiryana stores and small Pakistani shops. The shopkeeper speaks naturally in Urdu, Roman Urdu or English, for example *"Ali ne 500 diye aur Ahmed ne 1200 ka saman udhaar liya"*. AI turns that into transaction proposals. The shopkeeper approves them, and only then does the backend write the ledger and calculate balances.

> Built for **AWSome Build Hackathon 1.0** (AWS Student Builder Group, GIKI), theme **"Karobar, Redefined"**.
> Submissions close **9:00 AM, Saturday 12 December 2026**.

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
| [demo-data.md](docs/demo-data.md) | The fictional demo shop and customers to seed |

## Stack at a glance

React + Tailwind · FastAPI (Python) · PostgreSQL · **Amazon Bedrock** (extraction) · **Amazon S3** (voice notes) · Whisper (Urdu speech-to-text) · Twilio WhatsApp Sandbox (stretch)

## Ground rules for everyone

- **The ledger must work without AI.** Manual entry is P0. If Bedrock is down, the shop still works.
- **AI proposes, people approve, code calculates.** No model output is ever written straight to `transactions`.
- **Never overwrite money.** Corrections are new entries with a reason.
- **Money is an integer number of rupees.** No floats.
- **No secrets in git.** Use `.env` (it is git-ignored). Copy from `.env.example`.
- **Only fake data.** Use the seed in [docs/demo-data.md](docs/demo-data.md). Label it `DEMO DATA` in the UI.
- **Work on a branch, open a PR into `main`, and keep `main` runnable.** Merge small and often. Integration time at the end is where hackathons die.
