from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.api.customers import _range
from app.config import get_settings
from app.context import Context, get_context
from app.db import get_db
from app.services import export, ledger_service

router = APIRouter(tags=["export"])


def _file(data: bytes, name: str) -> Response:
    return Response(data, media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": f'attachment; filename="{name}"'})


def _stamp() -> str:
    return datetime.now(ZoneInfo(get_settings().app_timezone)).strftime("%Y-%m-%d")


@router.get("/export/customers.csv")
def export_customers(db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    return _file(export.customers_csv(db, ctx), f"udhaaros-customers-{_stamp()}.csv")


@router.get("/export/ledger.csv")
def export_ledger(date_from: date | None = Query(None, alias="from"), date_to: date | None = Query(None, alias="to"),
                  customer_id: str | None = None, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    name = "all"
    if customer_id:
        c = ledger_service.get_customer(db, ctx, customer_id)  # 404 for another shop's customer
        customer_id = str(c.id)
        name = "-".join(c.name.lower().split())
    f, t = _range(date_from, date_to)
    span = f"{date_from or 'start'}-to-{date_to or _stamp()}"
    return _file(export.ledger_csv(db, ctx, f, t, customer_id), f"udhaaros-ledger-{name}-{span}.csv")
