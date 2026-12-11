import uuid

from sqlalchemy.orm import Session

from app.context import Context
from app.models import TransactionEvent


def log(db: Session, ctx: Context, event_type: str, *, transaction_id=None, proposal_id=None,
        customer_id=None, old_value=None, new_value=None, reason=None) -> TransactionEvent:
    ev = TransactionEvent(
        id=uuid.uuid4(), shop_id=ctx.shop_id, transaction_id=transaction_id, proposal_id=proposal_id,
        customer_id=customer_id, event_type=event_type, old_value=_json(old_value),
        new_value=_json(new_value), reason=reason, actor_id=ctx.actor_id,
    )
    db.add(ev)
    return ev


def _json(v):
    if v is None:
        return None
    if isinstance(v, dict):
        return {k: _json(x) for k, x in v.items()}
    if isinstance(v, list):
        return [_json(x) for x in v]
    if isinstance(v, (str, int, float, bool)):
        return v
    return str(v)
