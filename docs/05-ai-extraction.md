# 05 · AI extraction contract (Amazon Bedrock)

The model's only job is **language → structured proposal**. It does not match customers against the DB, does not do arithmetic on balances, and does not post anything.

## Bedrock call

- API: **Bedrock Runtime `Converse`** via `boto3` (`bedrock-runtime` client).
- Model: any Claude Haiku- or Sonnet-class model enabled in your account and region. Put its ID in `BEDROCK_MODEL_ID`. Haiku-class is cheaper and fast enough; switch to Sonnet-class only if the golden tests in [09](09-demo-script-and-tests.md) fail.
- Structured output: define one **tool** named `record_proposals` whose `inputSchema` is the JSON schema below, and force it with `toolChoice: {"tool": {"name": "record_proposals"}}`. Read the arguments from the `toolUse` block. This gives far more reliable JSON than "reply in JSON".
- `temperature: 0`, `maxTokens: 1000`, timeout 15 s.
- On a validation failure, retry **once**, adding the pydantic error message to the prompt. If it fails again, return `AI_INVALID_OUTPUT` and let the UI fall back to manual entry.
- Log the model ID, latency and token counts per call (useful for the "cost" question from judges).
- **Fallback:** if the Bedrock call fails (not configured, access denied, throttled, timeout), the same prompt and tool schema go to Groq's OpenAI-compatible API (`GROQ_MODEL`, default `openai/gpt-oss-120b`) with a forced function call. The proposal stores `provider`, and the same post-processing runs, so a fallback answer is checked exactly like a Bedrock one. `services/llm.py` owns the order.

### What we send

```
system: <SYSTEM PROMPT below>
user:   KNOWN_CUSTOMERS (names and aliases only, no phones):
        - Ali Raza (aliases: ali bhai)
        - Ali Khan
        - Ahmed Siddiqui (aliases: ahmed)
        - Bilal
        ...
        MESSAGE:
        """Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya"""
```

The customer list helps with spelling only. Matching is still done by our code.

## JSON contract (tool input schema)

```json
{
  "type": "object",
  "additionalProperties": false,
  "required": ["transactions", "unparsed"],
  "properties": {
    "transactions": {
      "type": "array",
      "maxItems": 10,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["customer_mention", "type", "amount", "needs_clarification", "evidence"],
        "properties": {
          "customer_mention": { "type": "string", "description": "Name exactly as said in the message" },
          "type": { "type": "string", "enum": ["CREDIT", "PAYMENT", "ADJUSTMENT", "UNKNOWN"] },
          "direction": { "type": ["string", "null"], "enum": ["INCREASE", "DECREASE", null] },
          "amount": { "type": ["integer", "null"], "description": "Final amount in whole PKR after any self-correction; null if not stated" },
          "self_correction": {
            "type": ["object", "null"],
            "properties": { "from": { "type": "integer" }, "to": { "type": "integer" } }
          },
          "note": { "type": ["string", "null"], "maxLength": 120 },
          "needs_clarification": { "type": "boolean" },
          "clarification_reason": {
            "type": ["string", "null"],
            "enum": ["DIRECTION_UNCLEAR", "AMOUNT_MISSING", "AMOUNT_UNCLEAR", "CUSTOMER_UNCLEAR",
                     "BALANCE_STATEMENT_NOT_TXN", "CORRECTION_OF_PAST_ENTRY", "OTHER", null]
          },
          "evidence": { "type": "string", "description": "The exact span of the message this came from" }
        }
      }
    },
    "unparsed": { "type": "array", "items": { "type": "string" }, "description": "Parts of the message that were not transactions" }
  }
}
```

The pydantic model in `backend/app/schemas/ai.py` mirrors this exactly, with `extra="forbid"`.

## System prompt (starting point; tune with the golden tests)

```
You convert a Pakistani shopkeeper's message into PROPOSED customer-credit (udhaar) entries.
The message may be Urdu script, Roman Urdu, English, or a mix. It may be a speech transcript with errors.
The speaker is the SHOP OWNER.

Call the tool record_proposals exactly once.

Types (from the shop's point of view):
- CREDIT  = the customer took goods/services and now owes more.
  Cues: "udhaar liya", "saman liya", "le gaya", "khaata mein likh do", "ko saman diya", "credit pe".
- PAYMENT = the customer paid the shop money; they owe less.
  Cues: "ne paise diye", "ne 500 diye", "jama karwaye", "ada kiye", "wapas kiye", "paid".
- ADJUSTMENT = the owner explicitly corrects an earlier entry. Set direction INCREASE/DECREASE only if obvious;
  otherwise type UNKNOWN with clarification_reason CORRECTION_OF_PAST_ENTRY.
- UNKNOWN = you cannot tell. Set needs_clarification=true.

Direction rules:
- "<name> ne <amount> diye" (customer gave) → PAYMENT.
- "<name> ko <amount> diye" is ambiguous (did the shop give cash, or give goods worth that?) → type UNKNOWN,
  needs_clarification=true, DIRECTION_UNCLEAR — unless the message says "saman"/"cheezein"/"udhaar", then CREDIT.
- "<name> ka <amount> baqi hai" describes an existing balance, not a new entry → type UNKNOWN,
  needs_clarification=true, BALANCE_STATEMENT_NOT_TXN.

Amounts:
- Return whole rupees as an integer. "1200", "12 sau", "baara sau", "1.2k", "bara so" → 1200. "do hazaar" → 2000.
  "dhai hazaar" → 2500. "saadhe teen sau" → 350.
- Self-corrections inside the message ("1200 nahi 1500", "1200... nahi nahi 1500", "sorry 1500") → amount is the
  LAST stated value; fill self_correction {from, to}.
- If no amount is stated, amount=null and AMOUNT_MISSING.

People:
- One entry per customer per action. "Ali ne 500 diye aur Ahmed ne 1200 ka saman liya" → two entries.
- Copy the name exactly as said into customer_mention. Do NOT pick between people with the same first name.
- Never invent customers, amounts, dates or transactions.

Do NOT compute or state any balance. Do NOT approve anything. Put greetings/chit-chat in unparsed.
```

## Post-processing (deterministic code, after the model)

Run in this order in `ai_extractor.py` → `matcher.py` → `ledger_service.validate_item()`:

1. **Schema**: pydantic-validate. On failure, retry once, then error.
2. **Amount**: must be an integer, `> 0` and `<= MAX_TXN_AMOUNT` (default 500,000). Otherwise add `AMOUNT_INVALID` and set `can_approve=false`.
3. **Self-correction check**: if `self_correction` is present, check that both numbers appear in `evidence` (digits or the words parser). Add warning `SELF_CORRECTION_APPLIED` so the UI shows "1200 → 1500".
4. **Number sanity**: extract the numbers from `evidence` with our own regex and words parser (`services/numbers.py`: hazaar, sau, lakh, dhai, saadhe, paune, sawa). If the model's amount is not one of them, add `AMOUNT_NOT_IN_TEXT` and set `can_approve=false`.
5. **Type**: `UNKNOWN` sets `can_approve=false` (the owner picks the type in the card). An `ADJUSTMENT` from AI always needs the owner to choose the target transaction and type a reason; it is never one-tap.
6. **Customer matching** (below).
7. `can_approve = match.status == MATCHED and no blocking warnings and needs_clarification == false`.

## Customer matching rules (`matcher.py`)

Normalise both sides: lowercase; trim; remove honorifics and suffixes (`bhai, sahab, sb, saab, ji, baji, uncle, aunty, chacha, bhaiya`); collapse spaces; map common transliteration variants (`muhammad/mohammad/muhammed/m.`, `ahmed/ahmad`, `bilal/bilaal`).

| Step | Rule | Result |
|---|---|---|
| 1 | Exact match on full normalised name or an alias, exactly one customer | `MATCHED` |
| 2 | First-name match where exactly one active customer has that first name | `MATCHED` |
| 3 | First-name (or exact) match on **2 or more** customers | `AMBIGUOUS` with all candidates (name, last 4 phone digits, balance) |
| 4 | Trigram similarity ≥ 0.6 on exactly one customer | `MATCHED` with warning `FUZZY_MATCH` (the UI highlights the name) |
| 5 | Several fuzzy hits | `AMBIGUOUS` |
| 6 | Nothing | `NOT_FOUND`; the UI offers "Create customer" or "Pick customer" |

Never auto-create a customer. Never choose between ambiguous candidates in code. A disambiguating word in the mention ("Ali Raza", "Ali dukaan wale", "Ali 0101") can narrow it down, but only through the alias, full-name or last-4-digits rules.

## Golden test cases

Put these in `backend/tests/test_extraction_cases.py`. They run against the real Bedrock model (mark them `@pytest.mark.bedrock`) and are the regression suite for prompt changes. Expected output is **after** post-processing, using the seed data in [demo-data.md](demo-data.md).

| # | Input | Expected |
|---|---|---|
| G1 | `Ali Raza ne 500 diye` | 1 × PAYMENT 500, Ali Raza MATCHED, can_approve |
| G2 | `Ahmed ne 1200 ka saman udhaar liya` | 1 × CREDIT 1200, Ahmed Siddiqui MATCHED |
| G3 | `Ali ne 500 diye aur Ahmed ne 1200 ka saman liya` | 2 items; Ali → AMBIGUOUS (Ali Raza / Ali Khan); Ahmed CREDIT 1200 MATCHED |
| G4 | `Bilal ne 1200 nahi 1500 ka saman liya` | CREDIT 1500, self_correction 1200→1500 |
| G5 | `Bilal ne baara sau... nahi nahi pandrah sau jama karwaye` | PAYMENT 1500, self_correction 1200→1500 |
| G6 | `Ali ko 500 diye` | UNKNOWN, DIRECTION_UNCLEAR, can_approve=false |
| G7 | `Ahmed ka 1200 udhaar baqi hai` | UNKNOWN, BALANCE_STATEMENT_NOT_TXN, no posting |
| G8 | `Zubair ne 300 diye` (not a customer) | PAYMENT 300, NOT_FOUND |
| G9 | `Sana baji ne do hazaar diye aur Imran ne dhai hazaar ka ration liya` | PAYMENT 2000 (Sana MATCHED via honorific strip), CREDIT 2500 |
| G10 | `Ahmed ne kuch saman liya` | CREDIT, amount null, AMOUNT_MISSING |
| G11 | `pichli 5000 wali entry galat thi, 500 thi, Bilal ki` | UNKNOWN/ADJUSTMENT, CORRECTION_OF_PAST_ENTRY, never one-tap |
| G12 | `Assalam o alaikum, aaj mausam acha hai` | 0 transactions, text in unparsed |
| G13 | `علی رضا نے پانچ سو روپے دیے` (Urdu script) | PAYMENT 500, Ali Raza MATCHED |
| G14 | `Ahmed paid 750 and took 2 kg cheeni on credit for 400` | PAYMENT 750 + CREDIT 400, both Ahmed |

## Reminder drafting prompt (P1)

A separate Bedrock call. Input: customer display name, shop name, **balance computed by the backend**, days since last payment. Output: a message of at most 300 characters in polite Roman Urdu, with no threats, no interest or penalties, and no mention of other customers, ending with "(DEMO)" while in demo mode. After generation, check that the formatted balance string (for example `Rs 2,300`) appears verbatim. If it does not, use the fixed template in `services/reminders.py`.


## Hands-free mode (default since 12 Dec)

`AUTO_POST=true` (default). After the model and the code checks run, an entry is saved straight to the ledger, with no tap, only when **all** of these hold:

- the customer match is certain: an exact full name, a saved nickname, a phone suffix, the only customer with that first name, or a name the owner chose before;
- it is a plain udhaar (CREDIT) or jama (PAYMENT), not an adjustment;
- the amount appears in what was said, and there are no warnings other than a verified self-correction ("1200 nahi 1500").

Everything else waits for the owner exactly as before. That includes two Bilals, a fuzzy or approximate name, a new customer, an unclear direction, or "ka 1200 baqi hai".

**Why this customer.** Every match stores `match.why = {method, confidence, text, considered[]}`.
- The app shows this on each card.
- The ledger write's `TXN_POSTED` audit event carries it together with `auto: true`, so the reason stays on record.

**Learning.** When the owner picks between two customers for "Ali", the words they said ("ali") are saved as that customer's nickname and removed from anyone else. Next time "Ali" is saved to that customer hands-free, with the reason "Last time you said 'Ali' you chose Ali Raza". Nicknames can also be edited on the customer page.

**Undo.** `POST /transactions/{id}/undo` posts an equal and opposite adjustment, so the original stays in the append-only ledger. Undo is idempotent and is shown on every saved card. To go back to approving every entry, set `AUTO_POST=false`.
