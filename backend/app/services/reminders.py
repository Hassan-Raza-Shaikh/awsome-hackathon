"""Owner-approved payment reminders. Bedrock drafts wording from backend-computed figures;
the draft must contain the exact balance string or we fall back to a fixed template."""
import re
import uuid
from datetime import datetime, timezone
from urllib.parse import quote

from sqlalchemy.orm import Session

from app.context import Context
from app.errors import AppError, not_found
from app.models import Reminder, Shop
from app.services import audit_service, ledger_service, llm
from app.services.numbers import format_rs

REMINDER_SYSTEM = """You write short WhatsApp payment reminders for a Pakistani kiryana shop owner to send to a customer.
Write in polite Roman Urdu. At most 300 characters. No threats, no interest, no penalties, no deadlines,
no mention of any other customer. Use the balance string EXACTLY as given (for example "Rs 2,300"); never change
or recompute numbers. End the message with "(DEMO)". Reply with the message text only."""


def first_name(name: str) -> str:
    return name.split()[0] if name else name


def template(customer_name: str, shop_name: str, balance: int) -> str:
    shop_name = shop_name.replace("(DEMO)", "").strip()
    return (f"Assalam o Alaikum {first_name(customer_name)} bhai, umeed hai aap khairiyat se hon. "
            f"{shop_name} par aap ka {format_rs(balance)} baqi hai. Jab suhoolat ho ada kar dein. "
            f"Shukriya! (DEMO)")


def ai_draft(customer_name: str, shop_name: str, balance: int, days_since_payment: int | None,
             tone: str) -> tuple[str, str] | None:
    """Returns (text, provider) or None when no AI provider is reachable."""
    facts = (f"Customer: {first_name(customer_name)}\nShop: {shop_name}\nBalance: {format_rs(balance)}\n"
             f"Days since last payment: {days_since_payment if days_since_payment is not None else 'unknown'}\n"
             f"Tone: {tone}")
    try:
        text, provider = llm.complete(REMINDER_SYSTEM, facts, temperature=0.3, max_tokens=300)
    except llm.LLMUnavailable:
        return None
    text = text.strip().strip('"')
    return (text, provider) if text else None


def check_draft(text: str | None, balance: int) -> bool:
    """The exact backend balance must appear, and no other rupee figure may."""
    if not text or len(text) > 400:
        return False
    if format_rs(balance) not in text:
        return False
    amounts = {int(a.replace(",", "")) for a in re.findall(r"Rs\.?\s*([\d,]+)", text)}
    return amounts <= {balance}


def wa_phone(phone: str | None) -> str | None:
    digits = re.sub(r"\D", "", phone or "")
    if not digits:
        return None
    if digits.startswith("0"):
        digits = "92" + digits[1:]
    return digits


def draft(db: Session, ctx: Context, customer_id, tone: str = "polite") -> tuple[Reminder, dict]:
    cust = ledger_service.get_customer(db, ctx, customer_id)
    row = ledger_service.customer_rows(db, ctx.shop_id, ids=[cust.id])[0]
    balance = row["balance"]
    if balance <= 0:
        raise AppError(409, "NOTHING_OWED", f"{cust.name} has no balance to remind about")
    shop = db.get(Shop, ctx.shop_id)
    last_payment = row["last_payment_at"]
    days = (datetime.now(timezone.utc) - last_payment).days if last_payment else None
    drafted = ai_draft(cust.name, shop.name, balance, days, tone)
    if isinstance(drafted, str):  # tolerate older stubs returning text only
        drafted = (drafted, "bedrock")
    text, provider = drafted if drafted else (None, None)
    used_ai = check_draft(text, balance)
    if not used_ai:
        text = template(cust.name, shop.name, balance)
    r = Reminder(id=uuid.uuid4(), shop_id=ctx.shop_id, customer_id=cust.id, balance_at_draft=balance,
                 draft_text=text, status="DRAFT", created_by=ctx.actor_id)
    db.add(r)
    db.flush()
    audit_service.log(db, ctx, "REMINDER_DRAFTED", customer_id=cust.id,
                      new_value={"reminder_id": r.id, "balance": balance, "ai": used_ai,
                                 "provider": provider if used_ai else "template"})
    db.commit()
    return r, {"balance": balance, "last_payment_at": last_payment, "days_since_payment": days,
               "drafted_by": provider if used_ai else "template"}


def get(db: Session, ctx: Context, reminder_id) -> Reminder:
    try:
        r = db.get(Reminder, uuid.UUID(str(reminder_id)))
    except ValueError:
        r = None
    if r is None or r.shop_id != ctx.shop_id:
        raise not_found("Reminder")
    return r


def open_link(db: Session, ctx: Context, reminder_id, final_text: str) -> tuple[Reminder, str | None]:
    r = get(db, ctx, reminder_id)
    cust = ledger_service.get_customer(db, ctx, r.customer_id)
    final_text = (final_text or r.draft_text).strip()
    r.final_text = final_text
    if r.status == "DRAFT":
        r.status = "OPENED"
    phone = wa_phone(cust.phone)
    link = f"https://wa.me/{phone}?text={quote(final_text)}" if phone else None
    audit_service.log(db, ctx, "REMINDER_OPENED", customer_id=cust.id,
                      new_value={"reminder_id": r.id, "final_text": final_text})
    db.commit()
    return r, link


def send(db: Session, ctx: Context, reminder_id, final_text: str | None) -> Reminder:
    from app.services import whatsapp

    r = get(db, ctx, reminder_id)
    cust = ledger_service.get_customer(db, ctx, r.customer_id)
    text = (final_text or r.final_text or r.draft_text).strip()
    phone = wa_phone(cust.phone)
    if not phone:
        raise AppError(400, "NO_PHONE", "Customer has no phone number")
    whatsapp.send(f"whatsapp:+{phone}", text)
    r.final_text = text
    r.status = "SENT"
    r.sent_by = ctx.actor_id
    r.sent_at = datetime.now(timezone.utc)
    audit_service.log(db, ctx, "REMINDER_SENT", customer_id=cust.id,
                      new_value={"reminder_id": r.id, "final_text": text})
    db.commit()
    return r
