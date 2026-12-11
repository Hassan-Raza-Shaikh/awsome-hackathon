"""Answer "Kitna udhaar baqi hai?" from the database, never from the model (docs/01 success criteria)."""
import re

from sqlalchemy.orm import Session

from app.context import Context
from app.services import ledger_service
from app.services.matcher import Candidate, match

QUESTION = re.compile(r"\b(kitna|kitne|kitni|how much|balance|hisaab|hisab|owe|owes)\b|کتنا|کتنے|\?", re.I)
STOP = {
    "ka", "ki", "ke", "ko", "ne", "se", "par", "pe", "kitna", "kitne", "kitni", "udhaar", "udhar", "udhaar.",
    "baqi", "baaki", "baki", "hai", "hain", "he", "batao", "bataen", "bataiye", "how", "much", "does", "do",
    "owe", "owes", "is", "the", "of", "what", "whats", "balance", "hisaab", "hisab", "abhi", "total", "rs",
    "paise", "paisay", "rupay", "rupees", "aur", "and", "kya", "tell", "me", "kaa", "kay",
    "کا", "کی", "کے", "کتنا", "کتنے", "ادھار", "باقی", "ہے", "ہیں",
}


def looks_like_question(text: str) -> bool:
    return bool(QUESTION.search(text or ""))


def answer(db: Session, ctx: Context, text: str) -> dict:
    if not looks_like_question(text):
        return {"is_question": False, "answers": []}
    words = re.findall(r"[^\W\d_]+|\d{4}", text, re.UNICODE)
    runs, cur = [], []
    for w in words:
        if w.lower() in STOP:
            if cur:
                runs.append(" ".join(cur))
                cur = []
        else:
            cur.append(w)
    if cur:
        runs.append(" ".join(cur))
    rows = ledger_service.customer_rows(db, ctx.shop_id)
    by_id = {str(r["id"]): r for r in rows}
    cands = [Candidate(id=str(r["id"]), name=r["name"], phone=r["phone"], aliases=list(r["aliases"] or []),
                       balance=r["balance"]) for r in rows if r["is_active"]]
    answers = []
    for mention in runs:
        m = match(mention, cands)
        if m["status"] == "MATCHED":
            r = by_id[m["customer_id"]]
            answers.append({"mention": mention, "status": "MATCHED", "customer_id": r["id"], "name": r["name"],
                            "balance": r["balance"], "last_payment_at": r["last_payment_at"]})
        elif m["status"] == "AMBIGUOUS":
            answers.append({"mention": mention, "status": "AMBIGUOUS", "candidates": [
                {"customer_id": c["id"], "name": c["name"], "phone_last4": c["phone_last4"], "balance": c["balance"],
                 "last_payment_at": by_id[c["id"]]["last_payment_at"]} for c in m["candidates"]]})
    total = None
    if not answers and re.search(r"\b(total|kul|sab|sabka|all)\b", text, re.I):
        total = sum(r["balance"] for r in rows if r["balance"] > 0)
    return {"is_question": bool(answers) or total is not None, "answers": answers, "total_outstanding": total,
            "source": "ledger (SQL), not AI"}
