"""Twilio WhatsApp Sandbox: signature check, sending, and approve-card formatting."""
from app.config import get_settings
from app.errors import AppError
from app.services.numbers import format_rs

LABEL = {"CREDIT": "UDHAAR", "PAYMENT": "JAMA", "ADJUSTMENT": "ADJUST", "UNKNOWN": "??"}


def _client():
    s = get_settings()
    if not (s.twilio_account_sid and s.twilio_auth_token):
        raise AppError(503, "WHATSAPP_UNAVAILABLE", "Twilio is not configured")
    from twilio.rest import Client

    return Client(s.twilio_account_sid, s.twilio_auth_token)


def send(to: str, body: str) -> str:
    msg = _client().messages.create(from_=get_settings().twilio_whatsapp_from, to=to, body=body)
    return msg.sid


def valid_signature(url: str, params: dict, signature: str) -> bool:
    s = get_settings()
    if not s.twilio_auth_token:
        return False
    from twilio.request_validator import RequestValidator

    return RequestValidator(s.twilio_auth_token).validate(url, params, signature)


def approve_card(proposal: dict, base_url: str) -> str:
    items = [i for i in proposal["items"] if not i.get("dropped")]
    link = f"{base_url.rstrip('/')}/p/{proposal['proposal_id']}"
    if not items:
        return ("📒 UdhaarOS (DEMO DATA)\nIs message mein koi entry nahi mili. "
                "Dobara bolein ya type karein.")
    lines = ["📒 UdhaarOS (DEMO DATA)", f"Aap ki voice note se {len(items)} entr{'y' if len(items) == 1 else 'ies'}:", ""]
    for n, it in enumerate(items, 1):
        m = it["match"]
        who = m.get("name") or it["customer_mention"]
        amt = format_rs(it["amount"]) if it.get("amount") else "Rs ?"
        line = f"{n}) {who} — {LABEL.get(it['type'], it['type'])} {amt}"
        if it.get("correction") and "SELF_CORRECTION_APPLIED" in it["warnings"]:
            line += f"  ({it['correction']['from']} ➜ {it['correction']['to']} kiya)"
        if it.get("posted_transaction_id"):
            line += "  ✅ save ho gaya"
        elif m["status"] == "AMBIGUOUS":
            line += "  ⚠️ " + " / ".join(c["name"] for c in m["candidates"])
        elif m["status"] == "NOT_FOUND":
            line += "  ⚠️ naya customer?"
        elif not it["can_approve"]:
            line += "  ⚠️ check karein"
        lines.append(line)
    lines.append("")
    waiting = [i for i in items if not i.get("posted_transaction_id")]
    if not waiting:
        lines += ["Sab ledger mein save ho gaya ✅", f"Galti ho to Undo: {link}"]
    elif any(i.get("posted_transaction_id") for i in items):
        lines += [f"⚠️ Baqi entries web par theek karein: {link}"]
    elif all(i["can_approve"] for i in items):
        lines += ["Reply 1 = approve ✅   2 = reject ❌", f"Edit: {link}"]
    else:
        lines += [f"⚠️ Pehle web par theek karein: {link}", "Reply 2 = reject ❌"]
    return "\n".join(lines)


def approved_reply(result: dict) -> str:
    lines = ["✅ Ledger update ho gaya (DEMO DATA)"]
    for p in result["posted"]:
        lines.append(f"{p['customer_name']} ka naya balance: {format_rs(p['new_balance'])}")
    return "\n".join(lines)
