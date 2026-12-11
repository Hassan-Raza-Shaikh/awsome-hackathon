import uuid
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.context import Context, get_context
from app.db import get_db
from app.models import Customer, Shop
from app.schemas.api import CustomerCreate, CustomerUpdate
from app.services import audit_service, ledger_service
from app.services.matcher import normalize

router = APIRouter(tags=["customers"])


def _out(row: dict) -> dict:
    digits = "".join(ch for ch in (row.get("phone") or "") if ch.isdigit())
    return {
        "id": row["id"], "name": row["name"], "phone": row["phone"], "phone_last4": digits[-4:],
        "aliases": row.get("aliases") or [], "notes": row.get("notes"),
        "opening_balance": row["opening_balance"], "balance": row["balance"],
        "last_activity_at": row.get("last_activity_at"), "last_payment_at": row.get("last_payment_at"),
        "is_active": row["is_active"], "is_demo": row["is_demo"],
    }


@router.get("/customers")
def list_customers(q: str | None = None, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    rows = ledger_service.customer_rows(db, ctx.shop_id, q=q)
    if q:
        # also include matcher hits so "ali bhai" / Urdu script searches work
        nq = normalize(q)
        if nq:
            extra = [r for r in ledger_service.customer_rows(db, ctx.shop_id)
                     if nq in normalize(r["name"]) and r["id"] not in {x["id"] for x in rows}]
            rows += extra
    return [_out(r) for r in rows]


@router.post("/customers", status_code=201)
def create_customer(body: CustomerCreate, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    norm = normalize(body.name)
    dup = db.scalar(select(Customer).where(Customer.shop_id == ctx.shop_id, Customer.name_normalized == norm))
    c = Customer(id=uuid.uuid4(), shop_id=ctx.shop_id, name=body.name.strip(), name_normalized=norm,
                 phone=(body.phone or None), aliases=[a.strip().lower() for a in body.aliases if a.strip()],
                 notes=body.notes, opening_balance=body.opening_balance, is_active=True, is_demo=True)
    db.add(c)
    db.flush()
    audit_service.log(db, ctx, "CUSTOMER_CREATED", customer_id=c.id,
                      new_value={"name": c.name, "phone": c.phone, "opening_balance": c.opening_balance})
    db.commit()
    out = _out(ledger_service.customer_rows(db, ctx.shop_id, ids=[c.id])[0])
    out["warnings"] = ["DUPLICATE_NAME"] if dup else []
    return out


@router.get("/customers/{customer_id}")
def get_customer(customer_id: str, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    c = ledger_service.get_customer(db, ctx, customer_id)
    return _out(ledger_service.customer_rows(db, ctx.shop_id, ids=[c.id])[0])


@router.patch("/customers/{customer_id}")
def update_customer(customer_id: str, body: CustomerUpdate, db: Session = Depends(get_db),
                    ctx: Context = Depends(get_context)):
    c = ledger_service.get_customer(db, ctx, customer_id)
    changes = body.model_dump(exclude_unset=True)
    old = {k: getattr(c, k) for k in changes}
    for k, v in changes.items():
        if k == "aliases":
            v = [a.strip().lower() for a in v or [] if a.strip()]
        setattr(c, k, v)
        if k == "name":
            c.name_normalized = normalize(v)
    if changes:
        audit_service.log(db, ctx, "CUSTOMER_UPDATED", customer_id=c.id, old_value=old,
                          new_value={k: getattr(c, k) for k in changes})
    db.commit()
    return _out(ledger_service.customer_rows(db, ctx.shop_id, ids=[c.id])[0])


def _range(date_from: date | None, date_to: date | None) -> tuple[datetime | None, datetime | None]:
    tz = ZoneInfo(get_settings().app_timezone)
    f = datetime.combine(date_from, time.min, tz) if date_from else None
    t = datetime.combine(date_to + timedelta(days=1), time.min, tz) if date_to else None
    return f, t


@router.get("/customers/{customer_id}/ledger")
def customer_ledger(customer_id: str, date_from: date | None = Query(None, alias="from"),
                    date_to: date | None = Query(None, alias="to"), db: Session = Depends(get_db),
                    ctx: Context = Depends(get_context)):
    f, t = _range(date_from, date_to)
    return ledger_service.ledger(db, ctx, customer_id, f, t)


@router.get("/customers/{customer_id}/statement")
def customer_statement(customer_id: str, date_from: date | None = Query(None, alias="from"),
                       date_to: date | None = Query(None, alias="to"), db: Session = Depends(get_db),
                       ctx: Context = Depends(get_context)):
    f, t = _range(date_from, date_to)
    led = ledger_service.ledger(db, ctx, customer_id, f, t)
    shop = db.get(Shop, ctx.shop_id)
    e = led["entries"]
    totals = {
        "credit": sum(x["amount"] for x in e if x["type"] == "CREDIT"),
        "payments": sum(x["amount"] for x in e if x["type"] == "PAYMENT"),
        "adjustments": sum(x["signed_amount"] for x in e if x["type"] == "ADJUSTMENT"),
    }
    totals["net_change"] = totals["credit"] - totals["payments"] + totals["adjustments"]
    return led | {
        "shop": {"name": shop.name, "is_demo": shop.is_demo},
        "period": {"from": date_from, "to": date_to},
        "totals": totals,
        "generated_at": datetime.now(ZoneInfo(get_settings().app_timezone)),
        "label": "DEMO DATA",
        "footer": "Yeh statement UdhaarOS ledger se banayi gayi hai. (DEMO)",
    }
