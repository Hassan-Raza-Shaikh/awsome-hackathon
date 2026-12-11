# 01 · Product spec and MVP scope

## Core promise

A shopkeeper can keep customer credit records by speaking naturally. The software handles validation, balances, statements and the audit history.

**Product principle:** AI interprets language, and the backend owns the accounting. The AI never invents a balance, never changes the ledger quietly, and never writes a financial record without validation and a person's approval.

## Problem

- Kiryana and small retail shops in Pakistan sell a lot on credit (udhaar) to regular customers.
- The record lives in a notebook. Entries are rushed, partial payments get lost, and corrections are scribbles.
- Disputes are hard to settle without a clear history.
- Existing khata apps still need typed form entry. During a rush, that is slower than the notebook.
- Owners already live on **WhatsApp** and think and speak in **Urdu or Roman Urdu**.

## Users

| User | Goal |
|---|---|
| Shop owner (primary) | Record credit and payments fast; see total outstanding; know who to remind |
| Counter staff | Record entries consistently without arithmetic |
| Customer (indirect) | Get an accurate statement or polite reminder when the owner sends one |

For the hackathon there is **one demo shop and one owner**, with no login.

## Scope and priorities

This is the agreed hackathon scope. It differs from the original blueprint in four ways: WhatsApp input was added as a stretch goal, reminders moved up from P2 to P1, photo-to-ledger was cut, and login and roles were cut.

### P0: must work for the demo

| Feature | Done when |
|---|---|
| Customer directory | Create, search (name or phone), view and edit customers |
| Manual transaction entry | Record CREDIT or PAYMENT for a chosen customer, without any AI |
| Ledger and balance | Customer ledger shows entries with a running balance; balance is computed from approved entries only |
| AI text extraction | `POST /interpret` turns a Roman Urdu, Urdu or English sentence into one or more validated proposals |
| Review and approval | Each proposal can be edited, approved or rejected; only approval posts to the ledger |
| Audit trail | Every create, approve, reject and adjust is logged with actor, time and reason |
| Hard-input handling | Multiple transactions in one sentence, duplicate names, and in-sentence corrections all work (see [05](05-ai-extraction.md)) |

### P1: the differentiators, build right after P0

| Feature | Done when |
|---|---|
| Voice input in the web app | Record audio in the browser, transcribe it, show an **editable** transcript, then send it to `/interpret` |
| Payment reminders | Owner clicks "Remind" on a customer; the app drafts a polite Roman Urdu message with the backend-computed balance; owner edits it and sends it via a `wa.me` link from their own WhatsApp. **Nothing is sent automatically.** |
| Dashboard | Total outstanding, payments today, credit today, active customers, top balances, recent activity, all from DB queries |
| Statement | Printable customer statement for a date range that matches the ledger |
| Corrections | Adjust a posted entry by creating an ADJUSTMENT with a reason; the original stays visible |

### Stretch: only once P0 and P1 are solid

| Feature | Done when |
|---|---|
| **WhatsApp voice-note input** | Owner sends a voice note to the shop's WhatsApp sandbox number; UdhaarOS replies with an approve card ("1 = approve, 2 = reject, or open link to edit"); owner's reply posts or rejects. See [06](06-voice-and-whatsapp.md). |
| WhatsApp reminder send | After the owner approves a reminder draft, the system sends it via the sandbox to a teammate's phone acting as a demo customer |
| Overdue flag | Simple aging: balance with no payment in 30+ days |

If WhatsApp input is not reliable by **Saturday 2:00 AM**, drop it from the live demo and show web voice input instead. Keep it in the video only if it actually works.

### Cut (do not build)

- Photo-to-ledger / notebook OCR
- Login, users, roles and permissions (one seeded owner user is used as the actor)
- Multiple shops in the UI (keep `shop_id` in the schema, but seed one shop)
- Real payments, wallets or bank links
- Automatic messages to customers
- Credit scoring or deciding who deserves credit
- Tax, double-entry accounting, P&L
- Importing a real shop's notebook

## Screens

1. **Dashboard**: KPI tiles (total outstanding, payments today, credit today, active customers), top 5 balances, recent transactions, and the "Bolo / Likho" (speak / type) entry button. A visible `DEMO DATA` badge.
2. **Customers**: search by name or phone; list shows balance and last activity. Duplicate names show the phone suffix ("Ali · …0101").
3. **Entry (voice / text)**:
   1. Record or type.
   2. Transcript shown in an editable box. "Samjho" (interpret) button.
   3. Proposal cards appear, one per transaction: customer (with a picker if ambiguous), type, amount, note, and warnings.
   4. Per card: Approve / Edit / Reject. Plus "Approve all valid".
   5. A banner says *"Ledger has not changed yet"* until something is approved.
4. **Customer ledger**: entries in time order with running balance, who and when, adjustment reasons, a "Remind" button, and a "Statement" button.
5. **Reminder draft**: editable Roman Urdu text, balance shown, and an "Open in WhatsApp" button (wa.me link). Logs that a draft was created and opened.
6. **Audit log**: a filterable list of events.

Keep the UI bilingual where cheap: English labels with Roman Urdu hints. Big touch targets, since the owner is on a phone.

## Business rules

| Type | Meaning | Effect on what the customer owes |
|---|---|---|
| `CREDIT` | Goods given on udhaar | + amount |
| `PAYMENT` | Money received from the customer | − amount |
| `ADJUSTMENT` | Documented correction, with `direction` INCREASE or DECREASE and a required `reason` | ± amount |

**Balance** = opening balance + Σ approved CREDIT − Σ approved PAYMENT + Σ approved ADJUSTMENT(INCREASE) − Σ approved ADJUSTMENT(DECREASE)

Example: opening 1,500 + credit 1,200 − payment 500 = **2,200**.

Non-negotiable rules:

1. Only `APPROVED` transactions affect balances. Pending and rejected never do.
2. Amount is a positive integer of rupees, capped at `MAX_TXN_AMOUNT` (default 500,000).
3. A transaction must reference an existing customer in the same shop.
4. Ambiguous customer matches are resolved by the person, never by the code guessing.
5. Corrections create a new ADJUSTMENT or reversal. Nothing is ever updated or deleted in place.
6. A transaction and its audit event are saved in one DB transaction.
7. Approvals are idempotent. Approving the same proposal twice posts once.
8. Timestamps are stored in UTC and shown in `Asia/Karachi`.
9. AI output is never the authoritative financial record.
10. No customer phone numbers are sent to the AI model.

## Success criteria

- A normal entry takes under 10 seconds from speaking to approved.
- Nothing posts when the customer, amount or direction is uncertain.
- Every balance can be explained line by line from the ledger.
- Corrections leave a visible trail.
- "Kitna udhaar baqi hai?" is answered from the database, not the model.
