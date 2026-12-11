from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.context import Context, get_context
from app.db import get_db
from app.schemas.api import ReminderDraftRequest, ReminderTextRequest
from app.services import reminders

router = APIRouter(tags=["reminders"])


@router.post("/customers/{customer_id}/reminders/draft")
def draft_reminder(customer_id: str, body: ReminderDraftRequest, db: Session = Depends(get_db),
                   ctx: Context = Depends(get_context)):
    r, info = reminders.draft(db, ctx, customer_id, body.tone)
    return {"reminder_id": r.id, "draft_text": r.draft_text, "wa_link": None, **info}


@router.post("/reminders/{reminder_id}/open")
def open_reminder(reminder_id: str, body: ReminderTextRequest, db: Session = Depends(get_db),
                  ctx: Context = Depends(get_context)):
    r, link = reminders.open_link(db, ctx, reminder_id, body.final_text)
    return {"reminder_id": r.id, "status": r.status, "wa_link": link}


@router.post("/reminders/{reminder_id}/send")
def send_reminder(reminder_id: str, body: ReminderTextRequest, db: Session = Depends(get_db),
                  ctx: Context = Depends(get_context)):
    """Stretch: only ever called from an explicit owner click."""
    r = reminders.send(db, ctx, reminder_id, body.final_text)
    return {"reminder_id": r.id, "status": r.status, "sent_at": r.sent_at}
