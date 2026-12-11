"""Accounting lives here, in plain code: validation, posting, balances, adjustments.

Rules: append-only transactions; balance computed by SQL from APPROVED rows; integer rupees;
a transaction and its TXN_POSTED event are written in the same DB transaction.
"""
import uuid
from datetime import datetime

from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.config import get_settings
from app.context import Context
from app.errors import AppError, not_found
from app.models import Customer, PendingProposal, Transaction, User
from app.services import audit_service

TYPES = {"CREDIT", "PAYMENT", "ADJUSTMENT"}

SIGNED = """CASE
  WHEN t.type = 'CREDIT' THEN t.amount
  WHEN t.type = 'PAYMENT' THEN -t.amount
  WHEN t.type = 'ADJUSTMENT' AND t.direction = 'INCREASE' THEN t.amount
  WHEN t.type = 'ADJUSTMENT' AND t.direction = 'DECREASE' THEN -t.amount
END"""


def signed_amount(type_: str, direction: str | None, amount: int) -> int:
    if type_ == "CREDIT" or (type_ == "ADJUSTMENT" and direction == "INCREASE"):
        return amount
    return -amount


# ---------- validation ----------

def amount_problem(amount) -> str | None:
    if amount is None:
        return "AMOUNT_MISSING"
    if isinstance(amount, bool) or not isinstance(amount, int):
        return "AMOUNT_INVALID"
    if amount <= 0 or amount > get_settings().max_txn_amount:
        return "AMOUNT_INVALID"
    return None


def validate_entry(type_: str, amount, direction: str | None, reason: str | None) -> None:
    if type_ not in TYPES:
        raise AppError(400, "INVALID_TYPE", f"Unknown type {type_!r}")
    p = amount_problem(amount)
    if p:
        raise AppError(400, p, f"Amount must be a whole number of rupees between 1 and "
                               f"{get_settings().max_txn_amount:,}")
    if type_ == "ADJUSTMENT":
        if direction not in ("INCREASE", "DECREASE"):
            raise AppError(400, "DIRECTION_REQUIRED", "Adjustment needs direction INCREASE or DECREASE")
        if not (reason or "").strip():
            raise AppError(400, "REASON_REQUIRED", "Adjustment needs a reason")
    elif direction is not None:
        raise AppError(400, "INVALID_DIRECTION", "Only adjustments have a direction")


def get_customer(db: Session, ctx: Context, customer_id) -> Customer:
    try:
        cid = uuid.UUID(str(customer_id))
    except ValueError:
        raise not_found("Customer")
    c = db.get(Customer, cid)
    if c is None or c.shop_id != ctx.shop_id:
        raise not_found("Customer")
    return c


# ---------- balances ----------

def balances(db: Session, shop_id, customer_ids=None) -> dict[uuid.UUID, int]:
    sql = f"""
      SELECT c.id, c.opening_balance + COALESCE(SUM({SIGNED}), 0) AS balance
      FROM customers c
      LEFT JOIN transactions t ON t.customer_id = c.id AND t.shop_id = c.shop_id AND t.status = 'APPROVED'
      WHERE c.shop_id = :shop_id {"AND c.id = ANY(:ids)" if customer_ids is not None else ""}
      GROUP BY c.id"""
    params = {"shop_id": shop_id}
    if customer_ids is not None:
        params["ids"] = list(customer_ids)
    return {r.id: int(r.balance) for r in db.execute(text(sql), params)}


def balance(db: Session, shop_id, customer_id) -> int:
    return balances(db, shop_id, [customer_id]).get(customer_id, 0)


def customer_rows(db: Session, shop_id, q: str | None = None, ids=None) -> list[dict]:
    where = ["c.shop_id = :shop_id"]
    params: dict = {"shop_id": shop_id}
    if q:
        where.append("""(c.name ILIKE :q OR c.name_normalized ILIKE :q OR c.phone ILIKE :q
                        OR regexp_replace(coalesce(c.phone,''), '\\D', '', 'g') LIKE :qd
                        OR EXISTS (SELECT 1 FROM unnest(c.aliases) a WHERE a ILIKE :q))""")
        params["q"] = f"%{q.strip()}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        params["qd"] = f"%{digits}%" if digits else "__no_digits__"
    if ids is not None:
        where.append("c.id = ANY(:ids)")
        params["ids"] = list(ids)
    sql = f"""
      SELECT c.id, c.name, c.phone, c.aliases, c.notes, c.opening_balance, c.is_active, c.is_demo,
             c.created_at,
             c.opening_balance + COALESCE(SUM({SIGNED}) FILTER (WHERE t.status = 'APPROVED'), 0) AS balance,
             MAX(t.occurred_at) AS last_activity_at,
             MAX(t.occurred_at) FILTER (WHERE t.type = 'PAYMENT' AND t.status = 'APPROVED') AS last_payment_at
      FROM customers c
      LEFT JOIN transactions t ON t.customer_id = c.id AND t.shop_id = c.shop_id
      WHERE {" AND ".join(where)}
      GROUP BY c.id
      ORDER BY c.name"""
    return [dict(r._mapping) | {"balance": int(r.balance)} for r in db.execute(text(sql), params)]


# ---------- posting ----------

def post(db: Session, ctx: Context, *, customer_id, type_: str, amount: int, note=None,
         direction=None, reason=None, occurred_at: datetime | None = None, proposal_id=None,
         proposal_item=None, adjusts_txn_id=None, idempotency_key=None,
         event_type: str = "TXN_POSTED", extra: dict | None = None) -> Transaction:
    """Insert one approved transaction and its audit event. Caller commits."""
    validate_entry(type_, amount, direction, reason)
    cust = get_customer(db, ctx, customer_id)
    txn = Transaction(
        id=uuid.uuid4(), shop_id=ctx.shop_id, customer_id=cust.id, type=type_, direction=direction,
        amount=amount, note=(note or None), reason=(reason or None), status="APPROVED",
        proposal_id=proposal_id, proposal_item=proposal_item, adjusts_txn_id=adjusts_txn_id,
        created_by=ctx.actor_id, approved_by=ctx.actor_id, idempotency_key=idempotency_key,
    )
    if occurred_at is not None:
        txn.occurred_at = occurred_at
    db.add(txn)
    db.flush()
    audit_service.log(db, ctx, event_type, transaction_id=txn.id, proposal_id=proposal_id,
                      customer_id=cust.id, reason=reason,
                      new_value={"type": type_, "direction": direction, "amount": amount,
                                 "note": note, "adjusts_txn_id": adjusts_txn_id, **(extra or {})})
    return txn


def find_by_idempotency(db: Session, ctx: Context, key: str | None) -> Transaction | None:
    if not key:
        return None
    return db.scalar(select(Transaction).where(Transaction.shop_id == ctx.shop_id,
                                               Transaction.idempotency_key == key))


def post_manual(db: Session, ctx: Context, *, customer_id, type_, amount, note=None,
                occurred_at=None, idempotency_key=None) -> tuple[Transaction, bool]:
    """Returns (transaction, created). Same idempotency key → the original transaction."""
    existing = find_by_idempotency(db, ctx, idempotency_key)
    if existing:
        return existing, False
    if type_ == "ADJUSTMENT":
        raise AppError(400, "USE_ADJUST", "Use POST /transactions/{id}/adjust for corrections")
    try:
        txn = post(db, ctx, customer_id=customer_id, type_=type_, amount=amount, note=note,
                   occurred_at=occurred_at, idempotency_key=idempotency_key)
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = find_by_idempotency(db, ctx, idempotency_key)
        if existing:
            return existing, False
        raise
    return txn, True


def adjust(db: Session, ctx: Context, txn_id, *, direction: str, amount: int, reason: str,
           idempotency_key=None) -> tuple[Transaction, bool]:
    existing = find_by_idempotency(db, ctx, idempotency_key)
    if existing:
        return existing, False
    try:
        original = db.get(Transaction, uuid.UUID(str(txn_id)))
    except ValueError:
        original = None
    if original is None or original.shop_id != ctx.shop_id:
        raise not_found("Transaction")
    try:
        txn = post(db, ctx, customer_id=original.customer_id, type_="ADJUSTMENT", amount=amount,
                   direction=direction, reason=reason, adjusts_txn_id=original.id,
                   note=f"Correction of {original.type} Rs {original.amount:,}",
                   idempotency_key=idempotency_key, event_type="TXN_ADJUSTED")
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = find_by_idempotency(db, ctx, idempotency_key)
        if existing:
            return existing, False
        raise
    return txn, True


UNDO_REASON = "Undo: saved by mistake"


def undo(db: Session, ctx: Context, txn_id) -> tuple[Transaction, bool]:
    """Cancel a credit or payment with an equal and opposite adjustment. The original stays in the
    ledger (append-only); undoing twice returns the first undo."""
    try:
        original = db.get(Transaction, uuid.UUID(str(txn_id)))
    except ValueError:
        original = None
    if original is None or original.shop_id != ctx.shop_id:
        raise not_found("Transaction")
    if original.type not in ("CREDIT", "PAYMENT"):
        raise AppError(409, "CANNOT_UNDO", "Only a credit or payment can be undone; use Adjust for corrections")
    prior = db.scalar(select(Transaction).where(Transaction.adjusts_txn_id == original.id,
                                                Transaction.reason == UNDO_REASON))
    if prior:
        return prior, False
    direction = "DECREASE" if original.type == "CREDIT" else "INCREASE"
    return adjust(db, ctx, original.id, direction=direction, amount=original.amount, reason=UNDO_REASON,
                  idempotency_key=f"undo-{original.id}")


# ---------- ledger / statement ----------

def ledger(db: Session, ctx: Context, customer_id, date_from: datetime | None = None,
           date_to: datetime | None = None) -> dict:
    cust = get_customer(db, ctx, customer_id)
    sql = f"""
      SELECT t.id, t.type, t.direction, t.amount, t.note, t.reason, t.occurred_at, t.approved_at,
             t.adjusts_txn_id, t.proposal_id, ({SIGNED}) AS signed_amount,
             u.name AS approved_by_name, p.source AS source,
             SUM({SIGNED}) OVER (ORDER BY t.occurred_at, t.approved_at, t.id) AS cum
      FROM transactions t
      JOIN users u ON u.id = t.approved_by
      LEFT JOIN pending_proposals p ON p.id = t.proposal_id
      WHERE t.shop_id = :shop_id AND t.customer_id = :cid AND t.status = 'APPROVED'
      ORDER BY t.occurred_at, t.approved_at, t.id"""
    rows = db.execute(text(sql), {"shop_id": ctx.shop_id, "cid": cust.id}).all()
    opening = cust.opening_balance
    entries = []
    period_opening = opening
    for r in rows:
        running = opening + int(r.cum)
        if date_from and r.occurred_at < date_from:
            period_opening = running
            continue
        if date_to and r.occurred_at >= date_to:
            continue
        entries.append({
            "id": r.id, "type": r.type, "direction": r.direction, "amount": r.amount,
            "signed_amount": int(r.signed_amount), "running_balance": running, "note": r.note,
            "reason": r.reason, "occurred_at": r.occurred_at, "approved_by": r.approved_by_name,
            "source": r.source or "MANUAL", "adjusts_txn_id": r.adjusts_txn_id,
            "proposal_id": r.proposal_id,
        })
    closing = entries[-1]["running_balance"] if entries else period_opening
    return {
        "customer": {"id": cust.id, "name": cust.name, "phone": cust.phone, "is_demo": cust.is_demo},
        "opening_balance": period_opening if date_from else opening,
        "entries": entries,
        "closing_balance": closing,
    }


def approver_name(db: Session, user_id) -> str:
    u = db.get(User, user_id)
    return u.name if u else "?"


def proposal_source(db: Session, proposal_id) -> str:
    p = db.get(PendingProposal, proposal_id) if proposal_id else None
    return p.source if p else "MANUAL"
