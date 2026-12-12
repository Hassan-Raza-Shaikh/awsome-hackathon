"""Language → structured proposals via Amazon Bedrock (docs/05).

The model only interprets language. It does not match customers, compute balances or post anything.
"""
import json
from contextvars import ContextVar

from pydantic import ValidationError

from app.errors import AppError
from app.schemas.ai import TOOL_SCHEMA, AIOutput
from app.services import bedrock, llm

SYSTEM_PROMPT = """You convert a Pakistani shopkeeper's message into PROPOSED customer-credit (udhaar) entries.
The message may be Urdu script, Roman Urdu, English, or a mix. It may be a speech transcript with errors.
The speaker is the SHOP OWNER.

Call the tool record_proposals exactly once.

Types (from the shop's point of view):
- CREDIT  = the customer took goods/services and now owes more.
  Cues: "udhaar liya", "saman liya", "le gaya", "khaata mein likh do", "ko saman diya", "credit pe",
  Urdu script "ادھار لیا", "سامان لیا", "لے گیا", "کھاتے میں لکھ دو".
- PAYMENT = the customer paid the shop money; they owe less.
  Cues: "ne paise diye", "ne 500 diye", "jama karwaye", "ada kiye", "wapas kiye", "paid",
  Urdu script "نے پیسے دیے", "نے ۵۰۰ دیے", "جمع کروائے", "ادا کیے", "واپس کیے".
- Urdu script works exactly like Roman Urdu: "حمزہ اقبال نے پانچ سو روپے دیے" → PAYMENT 500 for "حمزہ اقبال".
  A name in KNOWN_CUSTOMERS may be said in either script; still copy it as said.
- ADJUSTMENT = the owner explicitly corrects an earlier entry. Set direction INCREASE/DECREASE only if obvious;
  otherwise type UNKNOWN with clarification_reason CORRECTION_OF_PAST_ENTRY.
- UNKNOWN = you cannot tell. Set needs_clarification=true.

Direction rules:
- "<name> ne <amount> diye" (customer gave) → PAYMENT.
- "<name> ko <amount> diye" is ambiguous (did the shop give cash, or give goods worth that?) → type UNKNOWN,
  needs_clarification=true, DIRECTION_UNCLEAR — unless the message says "saman"/"cheezein"/"udhaar", then CREDIT.
- "<name> ka <amount> baqi hai" describes an existing balance, not a new entry → type UNKNOWN,
  needs_clarification=true, BALANCE_STATEMENT_NOT_TXN.
- A message about an earlier entry being wrong ("pichli entry galat thi", "5000 wali entry 500 thi") is a
  correction of a past entry → needs_clarification=true, CORRECTION_OF_PAST_ENTRY.

Amounts:
- Return whole rupees as an integer. "1200", "12 sau", "baara sau", "1.2k", "bara so" → 1200. "do hazaar" → 2000.
  "dhai hazaar" → 2500. "saadhe teen sau" → 350.
- Self-corrections inside the message ("1200 nahi 1500", "1200... nahi nahi 1500", "sorry 1500") → amount is the
  LAST stated value; fill self_correction {from, to}.
- If no amount is stated, amount=null and AMOUNT_MISSING.

People:
- One entry per customer per action. "Ali ne 500 diye aur Ahmed ne 1200 ka saman liya" → two entries.
- The same customer can have two entries ("Ahmed paid 750 and took goods for 400" → PAYMENT 750 + CREDIT 400).
- Copy the name exactly as said into customer_mention (keep Urdu script if it was written in Urdu script).
  Do NOT pick between people with the same first name.
- Never invent customers, amounts, dates or transactions.
- evidence must be copied verbatim from the message.

Do NOT compute or state any balance. Do NOT approve anything. Put greetings/chit-chat in unparsed."""

TOOL_NAME = "record_proposals"
TOOL_DESCRIPTION = "Record the proposed udhaar ledger entries found in the shopkeeper's message."

# Which provider answered the current extraction ("bedrock" or "groq"); per request.
last_provider: ContextVar[str | None] = ContextVar("last_provider", default=None)


def build_user_message(text: str, known_customers: list[tuple[str, list[str]]]) -> str:
    lines = []
    for name, aliases in known_customers:
        lines.append(f"- {name}" + (f" (aliases: {', '.join(aliases)})" if aliases else ""))
    return ("KNOWN_CUSTOMERS (names and aliases only, no phones):\n" + "\n".join(lines)
            + f'\n\nMESSAGE:\n"""{text}"""')


def _call_model(messages: list[dict]) -> dict:
    """Returns the raw tool input dict. Separated so tests can stub it."""
    user = messages[0]["content"][0]["text"]
    out, provider = llm.tool_call(SYSTEM_PROMPT, user, tool_name=TOOL_NAME, description=TOOL_DESCRIPTION,
                                  schema=TOOL_SCHEMA, max_tokens=1000)
    last_provider.set(provider)
    return out


def extract(text: str, known_customers: list[tuple[str, list[str]]]) -> AIOutput:
    user = build_user_message(text, known_customers)
    messages = [{"role": "user", "content": [{"text": user}]}]
    last_err = None
    for attempt in range(2):
        try:
            raw = _call_model(messages)
            if isinstance(raw, str):
                raw = json.loads(raw)
            return AIOutput.model_validate(raw)
        except (llm.LLMUnavailable, bedrock.BedrockUnavailable) as e:
            raise AppError(503, "AI_UNAVAILABLE",
                           "AI is unavailable right now. Use manual entry.", {"reason": str(e)}) from e
        except (ValidationError, ValueError) as e:
            last_err = e
            messages = [{"role": "user", "content": [{"text": user + (
                f"\n\nYour previous tool call was invalid: {str(e)[:800]}\n"
                "Call record_proposals again with input that matches the schema exactly.")}]}]
    raise AppError(502, "AI_INVALID_OUTPUT",
                   "The AI returned an invalid answer twice. Use manual entry.",
                   {"reason": str(last_err)[:500]})
