from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.context import Context, get_context
from app.db import get_db
from app.models import Shop
from app.services import bedrock, groq, ledger_service, llm, stt

router = APIRouter(tags=["reports"])


def _today_start() -> datetime:
    tz = ZoneInfo(get_settings().app_timezone)
    return datetime.combine(datetime.now(tz).date(), time.min, tz)


@router.get("/shop")
def shop_info(db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    s = get_settings()
    shop = db.get(Shop, ctx.shop_id)
    return {"id": shop.id, "name": shop.name, "timezone": shop.timezone, "is_demo": shop.is_demo,
            "ai_enabled": bool(llm.available()), "bedrock_enabled": bool(s.bedrock_model_id),
            "groq_enabled": bool(s.groq_api_key), "groq_key_format_ok": s.groq_key_looks_valid if s.groq_api_key else None, "ai_order": llm.available(), "s3_enabled": bool(s.s3_bucket),
            "whatsapp_enabled": bool(s.twilio_account_sid and s.twilio_auth_token),
            "stt_installed": stt.available(), "aws_region": s.aws_region,
            "max_txn_amount": s.max_txn_amount, "bedrock_usage": bedrock.USAGE, "groq_usage": groq.USAGE}


@router.get("/dashboard/summary")
def dashboard(db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    rows = ledger_service.customer_rows(db, ctx.shop_id)
    today = _today_start()
    sums = db.execute(text("""
        SELECT COALESCE(SUM(amount) FILTER (WHERE type='PAYMENT'), 0) AS payments,
               COALESCE(SUM(amount) FILTER (WHERE type='CREDIT'), 0) AS credit
        FROM transactions WHERE shop_id=:s AND status='APPROVED' AND occurred_at >= :t"""),
        {"s": ctx.shop_id, "t": today}).one()
    pending = db.scalar(text("SELECT count(*) FROM pending_proposals WHERE shop_id=:s AND status='PENDING'"),
                        {"s": ctx.shop_id})
    recent = db.execute(text("""
        SELECT t.id, t.customer_id, c.name, t.type, t.direction, t.amount, t.occurred_at
        FROM transactions t JOIN customers c ON c.id=t.customer_id
        WHERE t.shop_id=:s AND t.status='APPROVED' ORDER BY t.occurred_at DESC, t.approved_at DESC LIMIT 8"""),
        {"s": ctx.shop_id}).all()
    tzname = get_settings().app_timezone
    daily_rows = db.execute(text("""
        SELECT (occurred_at AT TIME ZONE :tz)::date AS d,
               COALESCE(SUM(amount) FILTER (WHERE type='CREDIT'), 0) AS credit,
               COALESCE(SUM(amount) FILTER (WHERE type='PAYMENT'), 0) AS payments
        FROM transactions WHERE shop_id=:s AND status='APPROVED'
          AND occurred_at >= :since GROUP BY 1"""),
        {"s": ctx.shop_id, "tz": tzname, "since": today - timedelta(days=13)}).all()
    by_day = {r.d: r for r in daily_rows}
    daily = []
    for i in range(13, -1, -1):
        d = (today - timedelta(days=i)).date()
        r = by_day.get(d)
        daily.append({"date": d.isoformat(), "credit": int(r.credit) if r else 0,
                      "payments": int(r.payments) if r else 0})
    owing = sorted([r for r in rows if r["balance"] > 0], key=lambda r: -r["balance"])
    return {
        "total_outstanding": sum(r["balance"] for r in rows if r["balance"] > 0),
        "payments_today": int(sums.payments), "credit_today": int(sums.credit),
        "active_customers": sum(1 for r in rows if r["is_active"] and r["balance"] > 0),
        "pending_proposals": pending,
        "top_balances": [{"customer_id": r["id"], "name": r["name"], "balance": r["balance"],
                          "last_payment_at": r["last_payment_at"]} for r in owing[:5]],
        "recent": [{"transaction_id": r.id, "customer_id": r.customer_id, "customer": r.name, "type": r.type,
                    "direction": r.direction, "amount": r.amount, "occurred_at": r.occurred_at} for r in recent],
        "daily": daily,
        "is_demo": True,
    }


@router.get("/reports/outstanding")
def outstanding(min_balance: int = 1, overdue_days: int | None = None, db: Session = Depends(get_db),
                ctx: Context = Depends(get_context)):
    now = datetime.now(ZoneInfo("UTC"))
    out = []
    for r in ledger_service.customer_rows(db, ctx.shop_id):
        if r["balance"] < min_balance:
            continue
        ref = r["last_payment_at"] or r["created_at"]
        days = (now - ref).days if ref else None
        if overdue_days is not None and (days is None or days < overdue_days):
            continue
        out.append({"customer_id": r["id"], "name": r["name"], "balance": r["balance"],
                    "last_payment_at": r["last_payment_at"], "days_since_payment": days,
                    "overdue": days is not None and days >= 30})
    return sorted(out, key=lambda x: -x["balance"])


@router.get("/audit")
def audit(limit: int = 50, customer_id: str | None = None, event_type: str | None = None,
          db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    params = {"s": ctx.shop_id, "limit": min(max(limit, 1), 500)}
    where = "e.shop_id = :s"
    if customer_id:
        where += " AND e.customer_id = CAST(:c AS uuid)"
        params["c"] = customer_id
    if event_type:
        where += " AND e.event_type = :et"
        params["et"] = event_type
    rows = db.execute(text(f"""
        SELECT e.id, e.event_type, e.transaction_id, e.proposal_id, e.customer_id, c.name AS customer_name,
               e.old_value, e.new_value, e.reason, u.name AS actor, e.created_at
        FROM transaction_events e JOIN users u ON u.id = e.actor_id
        LEFT JOIN customers c ON c.id = e.customer_id
        WHERE {where} ORDER BY e.created_at DESC LIMIT :limit"""), params).all()
    return [dict(r._mapping) for r in rows]
