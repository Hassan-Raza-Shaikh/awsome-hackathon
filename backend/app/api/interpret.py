from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.context import Context, get_context
from app.db import get_db
from app.schemas.api import ApproveRequest, InterpretRequest, ProposalEdit, RejectRequest
from app.services import proposals

router = APIRouter(tags=["ai"])


@router.post("/interpret")
def interpret(body: InterpretRequest, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    p = proposals.interpret(db, ctx, body.text, body.source, body.audio_s3_key)
    return proposals.serialize(db, p)


@router.get("/proposals/{proposal_id}")
def get_proposal(proposal_id: str, db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    out = proposals.serialize(db, proposals.get(db, ctx, proposal_id))
    if out["audio_s3_key"]:
        from app.services import storage
        try:
            out["audio_url"] = storage.presign(out["audio_s3_key"]) or f"/api/audio/{out['audio_s3_key']}"
        except Exception:
            out["audio_url"] = None
    return out


@router.patch("/proposals/{proposal_id}")
def edit_proposal(proposal_id: str, body: ProposalEdit, db: Session = Depends(get_db),
                  ctx: Context = Depends(get_context)):
    edits = [i.model_dump(exclude_unset=True) for i in body.items]
    return proposals.serialize(db, proposals.edit(db, ctx, proposal_id, edits))


@router.post("/proposals/{proposal_id}/approve")
def approve_proposal(proposal_id: str, body: ApproveRequest, db: Session = Depends(get_db),
                     ctx: Context = Depends(get_context)):
    return proposals.approve(db, ctx, proposal_id, body.item_indexes, body.idempotency_key)


@router.post("/proposals/{proposal_id}/reject")
def reject_proposal(proposal_id: str, body: RejectRequest, db: Session = Depends(get_db),
                    ctx: Context = Depends(get_context)):
    return proposals.serialize(db, proposals.reject(db, ctx, proposal_id, body.reason))
