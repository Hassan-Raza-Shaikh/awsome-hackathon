# 04 · API contract

Base URL: `http://localhost:8000/api`. JSON in and out. Amounts are integers in rupees. Times are ISO-8601 UTC.

There is no auth in the MVP. The backend uses `DEMO_SHOP_ID` and `DEMO_OWNER_ID` from `.env` for every request. Keep that in one dependency (`get_context()`) so login can be added later without touching routes.

Errors use one shape:

```json
{ "error": { "code": "CUSTOMER_AMBIGUOUS", "message": "Two customers match 'Ali'", "details": {} } }
```

Frontend and backend agree on this file. If you change a route, change it here in the same PR.

---

## Customers

### `GET /customers?q=ali`
Search by name, alias or phone. Returns balances.
```json
[
  { "id": "…", "name": "Ali Raza", "phone": "0300-0000101", "balance": 2300,
    "last_activity_at": "2026-12-10T09:12:00Z", "is_demo": true }
]
```

### `POST /customers`
```json
{ "name": "Ali Khan", "phone": "0300-0000102", "aliases": ["ali bhai"], "opening_balance": 0, "notes": "DEMO DATA" }
```
→ `201` with the customer. Warn (but allow) if the name already exists: the response includes `"warnings": ["DUPLICATE_NAME"]`.

### `GET /customers/{id}`
Customer and computed `balance`.

### `PATCH /customers/{id}`
Name, phone, aliases or notes. Never balance. Logs `CUSTOMER_UPDATED`.

### `GET /customers/{id}/ledger?from=&to=`
```json
{
  "customer": { "id": "…", "name": "Ahmed" },
  "opening_balance": 1500,
  "entries": [
    { "id": "…", "type": "CREDIT", "direction": null, "amount": 1200, "signed_amount": 1200,
      "running_balance": 2700, "note": "saman", "reason": null, "occurred_at": "…",
      "approved_by": "Rehman (owner)", "source": "WHATSAPP", "adjusts_txn_id": null }
  ],
  "closing_balance": 2700
}
```

### `GET /customers/{id}/statement?from=&to=`
Same data as the ledger plus shop header, period totals (credit, payments, adjustments) and the `DEMO DATA` label, ready for a print view.

---

## Manual transactions (no AI)

### `POST /transactions`
```json
{ "customer_id": "…", "type": "PAYMENT", "amount": 500, "note": "cash",
  "occurred_at": null, "idempotency_key": "uuid-from-client" }
```
→ `201` with the transaction and the new balance. The same `idempotency_key` returns the original transaction with `200`.

### `POST /transactions/{id}/adjust`
```json
{ "direction": "DECREASE", "amount": 4500, "reason": "5000 likha tha, asal mein 500 tha", "idempotency_key": "…" }
```
Creates an ADJUSTMENT linked by `adjusts_txn_id`. The original is unchanged.

---

## AI interpretation and approval

### `POST /stt` (P1)
`multipart/form-data` with `audio` (webm, ogg, m4a or wav, up to 2 min).
```json
{ "transcript": "Ali ne 500 diye aur Ahmed ne 1200 ka saman liya", "audio_s3_key": "voice/2026/12/11/….webm", "language": "ur" }
```

### `POST /interpret`
Does **not** write to the ledger. Creates a `pending_proposals` row.
```json
{ "text": "Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya", "source": "TEXT", "audio_s3_key": null }
```
Response:
```json
{
  "proposal_id": "…",
  "status": "PENDING",
  "ledger_changed": false,
  "items": [
    {
      "index": 0,
      "type": "PAYMENT", "direction": null, "amount": 500, "note": "cash payment",
      "customer_mention": "Ali",
      "match": { "status": "AMBIGUOUS",
                 "candidates": [ { "id": "…", "name": "Ali Raza", "phone_last4": "0101", "balance": 2300 },
                                 { "id": "…", "name": "Ali Khan", "phone_last4": "0102", "balance": 800 } ] },
      "needs_clarification": true,
      "warnings": ["CUSTOMER_AMBIGUOUS"],
      "evidence": "Ali ne 500 diye",
      "can_approve": false
    },
    {
      "index": 1,
      "type": "CREDIT", "direction": null, "amount": 1500, "note": "saman udhaar",
      "customer_mention": "Ahmed",
      "match": { "status": "MATCHED", "customer_id": "…", "name": "Ahmed Siddiqui" },
      "needs_clarification": false,
      "warnings": ["SELF_CORRECTION_APPLIED"],
      "correction": { "from": 1200, "to": 1500 },
      "evidence": "1200 nahi 1500 ka saman udhaar liya",
      "can_approve": true
    }
  ],
  "unparsed": []
}
```
`can_approve` is true only when the match is `MATCHED`, the amount is valid, the type is known, and `needs_clarification` is false.

Errors: `AI_UNAVAILABLE` (503: the UI should offer manual entry), `AI_INVALID_OUTPUT` (502, after one retry), `EMPTY_TEXT` (400).

### `POST /ask`
`{ "text": "Bilal ka kitna udhaar baqi hai?" }` → balance answers from the ledger (SQL), never from the model. Same-name customers come back as `AMBIGUOUS` with each candidate. `"kul kitna baqi hai"` returns `total_outstanding`. Non-questions return `is_question: false`, and the UI then calls `/interpret`.

### `PATCH /proposals/{id}`
The owner edits items before approving (choose a customer, change amount or type, drop an item).
```json
{ "items": [ { "index": 0, "customer_id": "…(Ali Raza)", "amount": 500, "type": "PAYMENT" } ] }
```
Editable fields: `customer_id`, `amount`, `type`, `direction`, `reason`, `note`, `dropped`. An owner-entered amount skips the `AMOUNT_NOT_IN_TEXT` check; choosing a type settles `DIRECTION_UNCLEAR`.
Re-validates the items and logs `PROPOSAL_EDITED` with the old and new values.

### `GET /proposals?status=PENDING`
Recent proposals in a status, for the "waiting for approval" list.

### `GET /proposals/{id}`
For the WhatsApp edit link page. Includes `audio_url` (pre-signed S3 URL, 5 minutes) when the entry came from a voice note.

### `POST /proposals/{id}/approve`
```json
{ "item_indexes": [0, 1], "idempotency_key": "…" }
```
Omit `item_indexes` to approve every item that has `can_approve=true`.
- Fails with `409 NOT_APPROVABLE` if any chosen item has `can_approve=false`.
- In one DB transaction: insert transactions, `TXN_POSTED` events, and set the status `APPROVED` (or `PARTIALLY_APPROVED`).
- Repeating the call returns the same result and posts nothing new.

Response:
```json
{ "proposal_id": "…", "status": "APPROVED",
  "posted": [ { "transaction_id": "…", "customer_id": "…", "new_balance": 1800 },
              { "transaction_id": "…", "customer_id": "…", "new_balance": 4200 } ] }
```

### `POST /proposals/{id}/reject`
`{ "reason": "galat samjha" }` → status `REJECTED`, logs `PROPOSAL_REJECTED`, no balance change.

---

## Reminders (P1)

### `POST /customers/{id}/reminders/draft`
```json
{ "tone": "polite" }
```
→
```json
{ "reminder_id": "…", "balance": 2300, "last_payment_at": "2026-11-20T…",
  "draft_text": "Assalam o Alaikum Ali bhai, umeed hai aap khairiyat se hon. Rehman General Store par aap ka Rs 2,300 baqi hai. Jab suhoolat ho ada kar dein. Shukriya! (DEMO)",
  "wa_link": null }
```

### `POST /reminders/{id}/open`
`{ "final_text": "…edited by owner…" }` → `{ "wa_link": "https://wa.me/92300…?text=…" }`, status `OPENED`. The owner sends it from their own WhatsApp.

### `POST /reminders/{id}/send` (stretch)
Sends through Twilio. It must only be called from an explicit button click and is logged as `REMINDER_SENT`.

---

## Dashboard and reports

### `GET /dashboard/summary`
```json
{ "total_outstanding": 48250, "payments_today": 3500, "credit_today": 6200,
  "active_customers": 12, "pending_proposals": 1,
  "top_balances": [ { "customer_id": "…", "name": "Bilal", "balance": 9800 } ],
  "recent": [ { "transaction_id": "…", "customer": "Ahmed", "type": "CREDIT", "amount": 1500, "occurred_at": "…" } ],
  "is_demo": true }
```
"Today" means since midnight in `Asia/Karachi`.

### `GET /reports/outstanding?min_balance=&overdue_days=`
A list of customers with balance and days since their last payment.

### `GET /audit?limit=50&customer_id=`
Recent `transaction_events`, newest first.

---

### `GET /shop`
Shop name and which integrations are configured (`ai_enabled`, `s3_enabled`, `whatsapp_enabled`), plus running Bedrock token counts for the cost question.

## WhatsApp webhook (stretch)

### `POST /webhooks/whatsapp`
Twilio form-encoded (`From`, `Body`, `NumMedia`, `MediaUrl0`, `MediaContentType0`, `MessageSid`). It must:
1. Validate `X-Twilio-Signature`.
2. Ignore senders other than `OWNER_WHATSAPP`.
3. For audio: run STT, then interpret, then reply with the approve card.
4. For a "1" or "2" reply: approve or reject the owner's latest pending proposal (idempotency key = `MessageSid`).
5. For other text: treat it as text input to `/interpret`.
6. Respond within Twilio's timeout. Do the slow work in a background task and send the reply via the REST API.

## Export (CSV)

- `GET /api/export/customers.csv` returns one row per active customer: phone, nicknames, balance, opening balance, last payment, days since payment, and status (Overdue, Active or Settled).
- `GET /api/export/ledger.csv?from=YYYY-MM-DD&to=YYYY-MM-DD&customer_id=…` returns ledger entries, oldest first. All parameters are optional.
  - Columns: date (PKT), customer, type, amount, change to balance, balance after, note, correction reason, source, saved automatically, name said, why this customer, AI provider, recorded by, entry ID.
  - A `customer_id` from another shop returns 404.

Both files are UTF-8 with a BOM, so Excel shows Urdu names correctly. Text cells that start with `= + - @` are prefixed with `'` so that they cannot run as formulas.
