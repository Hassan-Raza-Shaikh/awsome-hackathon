"""Interpret → proposal → (edit) → approve/reject.

AI proposes, the owner approves, code posts. Nothing here writes `transactions` except approve().
"""
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.context import Context
from app.errors import AppError, not_found
from app.config import get_settings
from app.models import Customer, PendingProposal, Transaction, TransactionEvent
from app.services import ai_extractor, audit_service, ledger_service
from app.services.matcher import Candidate, match
from app.services.numbers import extract_numbers

BLOCKING = {
    "AMOUNT_MISSING", "AMOUNT_INVALID", "AMOUNT_NOT_IN_TEXT", "TYPE_UNKNOWN", "CUSTOMER_AMBIGUOUS",
    "CUSTOMER_NOT_FOUND", "DIRECTION_UNCLEAR", "BALANCE_STATEMENT_NOT_TXN", "SELF_CORRECTION_UNVERIFIED",
    "CORRECTION_OF_PAST_ENTRY", "ADJUSTMENT_NEEDS_DIRECTION_AND_REASON", "NEEDS_CLARIFICATION",
}
# Which owner edit settles which clarification reason.
SETTLED_BY = {
    "DIRECTION_UNCLEAR": {"type"}, "AMOUNT_MISSING": {"amount"}, "AMOUNT_UNCLEAR": {"amount"},
    "CUSTOMER_UNCLEAR": {"customer_id"}, "BALANCE_STATEMENT_NOT_TXN": {"type"},
    "CORRECTION_OF_PAST_ENTRY": {"type"}, "OTHER": {"type", "amount", "customer_id"}, None: {"type", "amount", "customer_id"},
}


def _learned(db: Session, ctx: Context) -> dict[str, set[str]]:
    """Nicknames that came from the owner's own choice (not typed in or seeded), per customer."""
    out: dict[str, set[str]] = {}
    for cid, nv in db.execute(select(TransactionEvent.customer_id, TransactionEvent.new_value).where(
            TransactionEvent.shop_id == ctx.shop_id, TransactionEvent.event_type == "CUSTOMER_UPDATED")):
        if nv and nv.get("learned_from"):
            out.setdefault(str(cid), set()).add(nv["learned_from"])
    return out


def _candidates(db: Session, ctx: Context) -> list[Candidate]:
    rows = ledger_service.customer_rows(db, ctx.shop_id)
    learned = _learned(db, ctx)
    return [Candidate(id=str(r["id"]), name=r["name"], phone=r["phone"], aliases=list(r["aliases"] or []),
                      balance=r["balance"],
                      learned={a for a in learned.get(str(r["id"]), set()) if a in (r["aliases"] or [])})
            for r in rows if r["is_active"]]


def evaluate(item: dict) -> dict:
    """Recompute warnings and can_approve for one item. Deterministic; no AI."""
    edited = set(item.get("edited_fields", []))
    w: list[str] = []
    m = item["match"]

    # amount
    p = ledger_service.amount_problem(item.get("amount"))
    if p:
        w.append(p)
    elif "amount" not in edited and item["amount"] not in item.get("numbers_in_text", []):
        w.append("AMOUNT_NOT_IN_TEXT")

    # self-correction
    sc = item.get("correction")
    if sc and "amount" not in edited:
        nums = item.get("numbers_in_text", [])
        if sc.get("from") in nums and sc.get("to") in nums and sc.get("to") == item.get("amount"):
            w.append("SELF_CORRECTION_APPLIED")
        else:
            w.append("SELF_CORRECTION_UNVERIFIED")

    # type
    t = item.get("type")
    if t == "UNKNOWN":
        w.append("TYPE_UNKNOWN")
    if t == "ADJUSTMENT" and (item.get("direction") not in ("INCREASE", "DECREASE")
                              or not (item.get("reason") or "").strip()):
        w.append("ADJUSTMENT_NEEDS_DIRECTION_AND_REASON")

    # clarification from the model, until the owner edits the relevant field
    if item.get("needs_clarification"):
        reason = item.get("clarification_reason")
        if not (edited & SETTLED_BY.get(reason, SETTLED_BY[None])):
            w.append(reason if reason in BLOCKING else "NEEDS_CLARIFICATION")

    # customer
    if m["status"] == "AMBIGUOUS":
        w.append("CUSTOMER_AMBIGUOUS")
    elif m["status"] == "NOT_FOUND":
        w.append("CUSTOMER_NOT_FOUND")
    w.extend(x for x in m.get("warnings", []) if x not in w)
    if item.get("evidence_not_in_text"):
        w.append("EVIDENCE_NOT_IN_TEXT")

    item["warnings"] = list(dict.fromkeys(w))
    item["can_approve"] = (
        m["status"] == "MATCHED"
        and not any(x in BLOCKING for x in item["warnings"])
        and not item.get("dropped")
    )
    return item


def interpret(db: Session, ctx: Context, text: str, source: str = "TEXT",
              audio_s3_key: str | None = None) -> PendingProposal:
    text = (text or "").strip()
    if not text:
        raise AppError(400, "EMPTY_TEXT", "Say or type something first")
    if source not in ("TEXT", "WEB_VOICE", "WHATSAPP"):
        raise AppError(400, "INVALID_SOURCE", "source must be TEXT, WEB_VOICE or WHATSAPP")
    cands = _candidates(db, ctx)
    ai_extractor.last_provider.set(None)
    ai = ai_extractor.extract(text, [(c.name, c.aliases) for c in cands])

    items = []
    full_numbers = extract_numbers(text)
    for i, t in enumerate(ai.transactions):
        in_text = t.evidence.strip() and t.evidence.strip().lower() in text.lower()
        nums = extract_numbers(t.evidence) if in_text else full_numbers
        m = match(t.customer_mention, cands)
        item = {
            "index": i,
            "type": t.type,
            "direction": t.direction if t.type == "ADJUSTMENT" else None,
            "amount": t.amount,
            "note": t.note,
            "reason": None,
            "customer_mention": t.customer_mention,
            "match": m,
            "customer_id": m.get("customer_id"),
            "needs_clarification": t.needs_clarification,
            "clarification_reason": t.clarification_reason,
            "evidence": t.evidence,
            "evidence_not_in_text": not in_text,
            "correction": t.self_correction.as_dict() if t.self_correction else None,
            "numbers_in_text": nums,
            "edited_fields": [],
            "dropped": False,
            "ai": t.model_dump(by_alias=True),
        }
        items.append(evaluate(item))

    prop = PendingProposal(
        id=uuid.uuid4(), shop_id=ctx.shop_id, source=source, source_text=text, audio_s3_key=audio_s3_key,
        parsed_json={"items": items, "unparsed": ai.unparsed, "provider": ai_extractor.last_provider.get()},
        status="PENDING", created_by=ctx.actor_id,
    )
    db.add(prop)
    db.flush()
    audit_service.log(db, ctx, "PROPOSAL_CREATED", proposal_id=prop.id,
                      new_value={"source": source, "text": text, "items": len(items),
                                 "provider": ai_extractor.last_provider.get()})
    db.commit()

    auto = [i["index"] for i in items if auto_ok(i)] if get_settings().auto_post else []
    if auto:
        data = dict(prop.parsed_json)
        data["items"] = [dict(i, auto_posted=i["index"] in auto) for i in items]
        prop.parsed_json = data
        db.commit()
        approve(db, ctx, prop.id, auto, auto=True)
        db.refresh(prop)
    return prop


def auto_ok(item: dict) -> bool:
    """Hands-free only when nothing is uncertain: a certain customer match, a plain credit or payment,
    the amount is in what was said, and no warning at all except a verified self-correction."""
    why = item["match"].get("why") or {}
    return (item["can_approve"] and why.get("confidence") == "high"
            and item["type"] in ("CREDIT", "PAYMENT")
            and all(w == "SELF_CORRECTION_APPLIED" for w in item["warnings"]))


def get(db: Session, ctx: Context, proposal_id, lock: bool = False) -> PendingProposal:
    try:
        pid = uuid.UUID(str(proposal_id))
    except ValueError:
        raise not_found("Proposal")
    q = select(PendingProposal).where(PendingProposal.id == pid, PendingProposal.shop_id == ctx.shop_id)
    if lock:
        q = q.with_for_update()
    p = db.scalar(q)
    if p is None:
        raise not_found("Proposal")
    return p


def _posted(db: Session, proposal_id) -> dict[int, Transaction]:
    rows = db.scalars(select(Transaction).where(Transaction.proposal_id == proposal_id))
    return {t.proposal_item: t for t in rows}


def remember_choice(db: Session, ctx: Context, mention: str, chosen: Customer) -> bool:
    """When the owner picks who “Bilal” meant, save what they said as that customer's nickname and
    take it off anyone else, so the same words are matched hands-free next time. Returns True if saved."""
    said = " ".join(mention.lower().split())
    if not said or said == chosen.name.lower() or len(said) > 60:
        return False
    for c in db.scalars(select(Customer).where(Customer.shop_id == ctx.shop_id)):
        aliases = list(c.aliases or [])
        if c.id == chosen.id and said not in aliases:
            c.aliases = aliases + [said]
            audit_service.log(db, ctx, "CUSTOMER_UPDATED", customer_id=c.id, old_value={"aliases": aliases},
                              new_value={"aliases": c.aliases, "learned_from": said})
        elif c.id != chosen.id and said in aliases:
            c.aliases = [a for a in aliases if a != said]
            audit_service.log(db, ctx, "CUSTOMER_UPDATED", customer_id=c.id, old_value={"aliases": aliases},
                              new_value={"aliases": c.aliases, "unlearned": said})
    return True


EDITABLE = {"customer_id", "amount", "type", "direction", "reason", "note", "dropped"}


def edit(db: Session, ctx: Context, proposal_id, edits: list[dict]) -> PendingProposal:
    p = get(db, ctx, proposal_id, lock=True)
    if p.status not in ("PENDING", "PARTIALLY_APPROVED"):
        raise AppError(409, "PROPOSAL_CLOSED", f"Proposal is {p.status}")
    posted = _posted(db, p.id)
    data = dict(p.parsed_json)
    items = [dict(i) for i in data["items"]]
    for e in edits:
        idx = e.get("index")
        if not isinstance(idx, int) or not (0 <= idx < len(items)):
            raise AppError(400, "INVALID_INDEX", f"No item {idx}")
        if idx in posted:
            raise AppError(409, "ALREADY_POSTED", f"Item {idx} is already in the ledger")
        item = items[idx]
        old = {k: item.get(k) for k in EDITABLE}
        edited = set(item.get("edited_fields", []))
        for k, v in e.items():
            if k == "index" or k not in EDITABLE or v == item.get(k):
                continue
            if k == "customer_id":
                c = ledger_service.get_customer(db, ctx, v)
                was = item["match"]
                learned = remember_choice(db, ctx, item.get("customer_mention") or "", c)
                item["customer_id"] = str(c.id)
                item["match"] = {"status": "MATCHED", "customer_id": str(c.id), "name": c.name,
                                 "chosen_by_owner": True, "warnings": [],
                                 "why": {"method": "owner_choice", "confidence": "high",
                                         "text": f"You chose {c.name} for “{item.get('customer_mention')}”"
                                                 + (". Next time it will pick them by itself" if learned else ""),
                                         "considered": (was.get("why") or {}).get("considered", [])}}
            elif k == "type":
                if v not in ("CREDIT", "PAYMENT", "ADJUSTMENT"):
                    raise AppError(400, "INVALID_TYPE", "type must be CREDIT, PAYMENT or ADJUSTMENT")
                item["type"] = v
                if v != "ADJUSTMENT":
                    item["direction"] = None
            elif k == "amount":
                if isinstance(v, bool) or not isinstance(v, int):
                    raise AppError(400, "AMOUNT_INVALID", "amount must be a whole number")
                item["amount"] = v
            else:
                item[k] = v
            edited.add(k)
        item["edited_fields"] = sorted(edited)
        evaluate(item)
        items[idx] = item
        new = {k: item.get(k) for k in EDITABLE}
        if old != new:
            audit_service.log(db, ctx, "PROPOSAL_EDITED", proposal_id=p.id,
                              customer_id=item.get("customer_id"), old_value=old,
                              new_value=new | {"index": idx})
    data["items"] = items
    p.parsed_json = data
    db.commit()
    return p


def approve(db: Session, ctx: Context, proposal_id, item_indexes: list[int] | None,
            idempotency_key: str | None = None, auto: bool = False) -> dict:
    p = get(db, ctx, proposal_id, lock=True)
    items = p.parsed_json["items"]
    if item_indexes is None:
        item_indexes = [i["index"] for i in items if i["can_approve"]]
    posted = _posted(db, p.id)

    if p.status in ("REJECTED", "EXPIRED"):
        raise AppError(409, "PROPOSAL_CLOSED", f"Proposal is {p.status}")
    if not item_indexes:
        raise AppError(409, "NOT_APPROVABLE", "Nothing to approve. Fix the highlighted items first.")
    for idx in item_indexes:
        if not (0 <= idx < len(items)):
            raise AppError(400, "INVALID_INDEX", f"No item {idx}")
        if idx not in posted and not items[idx]["can_approve"]:
            raise AppError(409, "NOT_APPROVABLE", f"Item {idx + 1} needs your attention first",
                           {"index": idx, "warnings": items[idx]["warnings"]})

    for idx in item_indexes:
        if idx in posted:
            continue
        it = items[idx]
        txn = ledger_service.post(
            db, ctx, customer_id=it["customer_id"], type_=it["type"], amount=it["amount"],
            note=it.get("note"), direction=it.get("direction") if it["type"] == "ADJUSTMENT" else None,
            reason=it.get("reason"), proposal_id=p.id, proposal_item=idx,
            extra={"auto": auto, "said": it.get("customer_mention"), "why": it["match"].get("why")},
        )
        posted[idx] = txn

    live = [i["index"] for i in items if not i.get("dropped")]
    p.status = "APPROVED" if all(i in posted for i in live) else "PARTIALLY_APPROVED"
    p.decided_by = ctx.actor_id
    p.decided_at = datetime.now(timezone.utc)
    db.commit()

    bals = ledger_service.balances(db, ctx.shop_id, {posted[i].customer_id for i in item_indexes})
    return {
        "proposal_id": p.id, "status": p.status, "idempotency_key": idempotency_key,
        "posted": [{"index": i, "transaction_id": posted[i].id, "customer_id": posted[i].customer_id,
                    "customer_name": items[i]["match"].get("name"), "type": posted[i].type,
                    "amount": posted[i].amount, "new_balance": bals.get(posted[i].customer_id)}
                   for i in item_indexes],
    }


def reject(db: Session, ctx: Context, proposal_id, reason: str | None) -> PendingProposal:
    p = get(db, ctx, proposal_id, lock=True)
    if p.status == "REJECTED":
        return p
    if p.status != "PENDING":
        raise AppError(409, "PROPOSAL_CLOSED", f"Proposal is {p.status}; posted entries are corrected with Adjust")
    p.status = "REJECTED"
    p.decided_by = ctx.actor_id
    p.decided_at = datetime.now(timezone.utc)
    audit_service.log(db, ctx, "PROPOSAL_REJECTED", proposal_id=p.id, reason=reason)
    db.commit()
    return p


def latest_pending(db: Session, ctx: Context) -> PendingProposal | None:
    return db.scalar(select(PendingProposal)
                     .where(PendingProposal.shop_id == ctx.shop_id, PendingProposal.status == "PENDING")
                     .order_by(PendingProposal.created_at.desc()).limit(1))


def serialize(db: Session, p: PendingProposal) -> dict:
    posted = _posted(db, p.id)
    undone = set(db.scalars(select(Transaction.adjusts_txn_id).where(
        Transaction.adjusts_txn_id.in_([t.id for t in posted.values()]),
        Transaction.reason.like("Undo%")))) if posted else set()
    items = []
    for it in p.parsed_json["items"]:
        m = it["match"]
        out_match = {k: v for k, v in m.items() if k != "warnings"}
        items.append({
            "index": it["index"], "type": it["type"], "direction": it.get("direction"),
            "amount": it.get("amount"), "note": it.get("note"), "reason": it.get("reason"),
            "customer_mention": it["customer_mention"], "match": out_match,
            "customer_id": it.get("customer_id"),
            "needs_clarification": it["needs_clarification"],
            "clarification_reason": it.get("clarification_reason"),
            "warnings": it["warnings"], "evidence": it["evidence"], "correction": it.get("correction"),
            "can_approve": it["can_approve"] and it["index"] not in posted,
            "dropped": it.get("dropped", False),
            "posted_transaction_id": posted[it["index"]].id if it["index"] in posted else None,
            "auto_posted": bool(it.get("auto_posted")) and it["index"] in posted,
            "undone": it["index"] in posted and posted[it["index"]].id in undone,
        })
    return {
        "proposal_id": p.id, "status": p.status, "source": p.source, "source_text": p.source_text,
        "audio_s3_key": p.audio_s3_key, "created_at": p.created_at,
        "ledger_changed": bool(posted), "items": items, "unparsed": p.parsed_json.get("unparsed", []),
        "provider": p.parsed_json.get("provider"),
    }


def customer_names(db: Session, ctx: Context) -> dict[str, str]:
    return {str(c.id): c.name for c in db.scalars(select(Customer).where(Customer.shop_id == ctx.shop_id))}
