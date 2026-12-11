"""CSV exports: customers with balances, and ledger entries (all customers or one) with the reason each
entry was saved. Opens in Excel/Google Sheets: UTF-8 with BOM (Urdu names survive), formula-injection safe."""
import csv
import io
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.context import Context
from app.models import PendingProposal, TransactionEvent
from app.services import ledger_service

TYPE = {"CREDIT": "Udhaar (credit)", "PAYMENT": "Jama (payment)", "ADJUSTMENT": "Durusti (adjustment)"}
SOURCE = {"MANUAL": "Manual", "TEXT": "Typed", "WEB_VOICE": "Voice", "WHATSAPP": "WhatsApp"}
OVERDUE_DAYS = 30


def safe(v) -> str:
    """Text cells starting with = + - @ would run as formulas in Excel; prefix them with '."""
    s = "" if v is None else str(v)
    return "'" + s if s[:1] in ("=", "+", "-", "@", "\t", "\r") else s


def _csv(header: list[str], rows: list[list]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf)
    w.writerow(header)
    w.writerows(rows)
    return ("﻿" + buf.getvalue()).encode("utf-8")


def _local(dt: datetime | None) -> str:
    if not dt:
        return ""
    return dt.astimezone(ZoneInfo(get_settings().app_timezone)).strftime("%Y-%m-%d %H:%M")


def customers_csv(db: Session, ctx: Context) -> bytes:
    now = datetime.now(ZoneInfo("UTC"))
    rows = []
    for r in sorted(ledger_service.customer_rows(db, ctx.shop_id), key=lambda r: -r["balance"]):
        if not r["is_active"]:
            continue
        lp = r.get("last_payment_at")
        days = (now - lp).days if lp else None
        status = "Settled" if r["balance"] <= 0 else (
            "Overdue" if days is None or days > OVERDUE_DAYS else "Active")
        rows.append([safe(r["name"]), safe(r["phone"]), safe(", ".join(r["aliases"] or [])), r["balance"],
                     r["opening_balance"], _local(lp), "" if days is None else days, status,
                     _local(r.get("last_activity_at"))])
    return _csv(["Customer", "Phone", "Also called", "Balance (Rs)", "Opening balance (Rs)", "Last payment",
                 "Days since payment", "Status", "Last activity"], rows)


def _reasons(db: Session, ctx: Context) -> dict[str, dict]:
    """transaction_id -> {auto, why} from the TXN_POSTED audit event, and AI provider from the proposal."""
    out: dict[str, dict] = {}
    for tid, nv in db.execute(select(TransactionEvent.transaction_id, TransactionEvent.new_value).where(
            TransactionEvent.shop_id == ctx.shop_id, TransactionEvent.event_type == "TXN_POSTED")):
        if tid and nv:
            out[str(tid)] = {"auto": bool(nv.get("auto")), "why": (nv.get("why") or {}).get("text", ""),
                             "said": nv.get("said") or ""}
    return out


def ledger_csv(db: Session, ctx: Context, date_from=None, date_to=None, customer_id=None) -> bytes:
    reasons = _reasons(db, ctx)
    providers = {str(i): (pj or {}).get("provider") for i, pj in db.execute(
        select(PendingProposal.id, PendingProposal.parsed_json).where(PendingProposal.shop_id == ctx.shop_id))}
    ids = [customer_id] if customer_id else [r["id"] for r in ledger_service.customer_rows(db, ctx.shop_id)]
    entries = []
    for cid in ids:
        led = ledger_service.ledger(db, ctx, cid, date_from, date_to)
        for e in led["entries"]:
            entries.append((led["customer"], e))
    entries.sort(key=lambda x: (x[1]["occurred_at"], str(x[1]["id"])))
    rows = []
    for cust, e in entries:
        why = reasons.get(str(e["id"]), {})
        rows.append([
            _local(e["occurred_at"]), safe(cust["name"]), TYPE.get(e["type"], e["type"]), e["amount"],
            e["signed_amount"], e["running_balance"], safe(e["note"]), safe(e["reason"]),
            SOURCE.get(e["source"], e["source"]), "Yes" if why.get("auto") else "No",
            safe(why.get("said", "")), safe(why.get("why", "")),
            (providers.get(str(e["proposal_id"])) or "") if e["proposal_id"] else "", safe(e["approved_by"]),
            str(e["id"]),
        ])
    return _csv(["Date", "Customer", "Type", "Amount (Rs)", "Change to balance (Rs)", "Balance after (Rs)",
                 "Note", "Correction reason", "Source", "Saved automatically", "Name said",
                 "Why this customer", "AI", "Recorded by", "Entry ID"], rows)
