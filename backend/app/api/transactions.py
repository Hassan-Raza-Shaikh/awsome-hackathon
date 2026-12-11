from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
from sqlalchemy.orm import Session

from app.context import Context, get_context
from app.db import get_db
from app.schemas.api import AdjustRequest, TransactionCreate
from app.services import ledger_service

router = APIRouter(tags=["transactions"])


def _out(db, ctx, txn) -> dict:
    return {
        "id": txn.id, "customer_id": txn.customer_id, "type": txn.type, "direction": txn.direction,
        "amount": txn.amount, "note": txn.note, "reason": txn.reason, "occurred_at": txn.occurred_at,
        "adjusts_txn_id": txn.adjusts_txn_id, "idempotency_key": txn.idempotency_key,
        "new_balance": ledger_service.balance(db, ctx.shop_id, txn.customer_id),
    }


@router.post("/transactions", status_code=201)
def create_transaction(body: TransactionCreate, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    txn, created = ledger_service.post_manual(
        db, ctx, customer_id=body.customer_id, type_=body.type, amount=body.amount, note=body.note,
        occurred_at=body.occurred_at, idempotency_key=body.idempotency_key)
    return JSONResponse(status_code=201 if created else 200, content=jsonable_encoder(_out(db, ctx, txn)))


@router.post("/transactions/{txn_id}/adjust", status_code=201)
def adjust_transaction(txn_id: str, body: AdjustRequest, db: Session = Depends(get_db),
                       ctx: Context = Depends(get_context)):
    txn, created = ledger_service.adjust(db, ctx, txn_id, direction=body.direction, amount=body.amount,
                                         reason=body.reason, idempotency_key=body.idempotency_key)
    return JSONResponse(status_code=201 if created else 200, content=jsonable_encoder(_out(db, ctx, txn)))


@router.post("/transactions/{txn_id}/undo", status_code=201)
def undo_transaction(txn_id: str, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    txn, created = ledger_service.undo(db, ctx, txn_id)
    return JSONResponse(status_code=201 if created else 200, content=jsonable_encoder(_out(db, ctx, txn)))
