"""Twilio WhatsApp Sandbox webhook (stretch). Same interpret/approve services as the web app."""
import logging

import httpx
from fastapi import APIRouter, BackgroundTasks, Request
from fastapi.responses import Response

from app.config import get_settings
from app.context import get_context
from app.db import SessionLocal
from app.errors import AppError
from app.services import ledger_service, proposals, storage, stt, whatsapp

router = APIRouter(tags=["whatsapp"])
log = logging.getLogger("udhaaros.whatsapp")
EMPTY_TWIML = '<?xml version="1.0" encoding="UTF-8"?><Response></Response>'


def _twiml() -> Response:
    return Response(content=EMPTY_TWIML, media_type="application/xml")


def _public_url(request: Request) -> str:
    base = get_settings().public_base_url.rstrip("/")
    return base + request.url.path


@router.post("/webhooks/whatsapp")
async def whatsapp_webhook(request: Request, background: BackgroundTasks):
    s = get_settings()
    form = dict((await request.form()).items())
    sig = request.headers.get("X-Twilio-Signature", "")
    if not whatsapp.valid_signature(_public_url(request), form, sig):
        return Response(status_code=403)
    sender = form.get("From", "")
    if not s.owner_whatsapp or sender != s.owner_whatsapp:
        return _twiml()  # ignore anyone who is not the shop owner

    body = (form.get("Body") or "").strip()
    num_media = int(form.get("NumMedia") or 0)
    sid = form.get("MessageSid", "")
    if num_media > 0 and (form.get("MediaContentType0") or "").startswith("audio/"):
        background.add_task(_handle_voice, sender, form["MediaUrl0"], form["MediaContentType0"])
    elif body in ("1", "2"):
        background.add_task(_handle_decision, sender, body, sid)
    elif body:
        background.add_task(_handle_text, sender, body, None, "WHATSAPP")
    return _twiml()


def _reply(to: str, text: str) -> None:
    try:
        whatsapp.send(to, text)
    except Exception as e:  # never crash the background task
        log.warning("whatsapp reply failed: %s", e)


def _handle_voice(sender: str, media_url: str, content_type: str) -> None:
    s = get_settings()
    try:
        r = httpx.get(media_url, auth=(s.twilio_account_sid, s.twilio_auth_token), follow_redirects=True,
                      timeout=30)
        r.raise_for_status()
        key = storage.put_audio(r.content, content_type)
        with SessionLocal() as db:
            names = [c["name"] for c in ledger_service.customer_rows(db, get_context().shop_id)]
        t = stt.transcribe(r.content, content_type, names)
    except AppError as e:
        _reply(sender, f"⚠️ {e.message}")
        return
    except Exception as e:
        log.exception("voice note failed")
        _reply(sender, f"⚠️ Voice note process nahi ho saka ({type(e).__name__}). Dobara bhejein ya type karein.")
        return
    _handle_text(sender, t.text, key, "WHATSAPP", heard=t.text)


def _handle_text(sender: str, text: str, audio_key: str | None, source: str, heard: str | None = None) -> None:
    ctx = get_context()
    with SessionLocal() as db:
        try:
            p = proposals.interpret(db, ctx, text, source, audio_key)
            card = whatsapp.approve_card(proposals.serialize(db, p), get_settings().public_base_url)
        except AppError as e:
            card = f"⚠️ {e.message}"
    if heard:
        card = f'🎙️ "{heard}"\n\n' + card
    _reply(sender, card)


def _handle_decision(sender: str, body: str, message_sid: str) -> None:
    ctx = get_context()
    with SessionLocal() as db:
        p = proposals.latest_pending(db, ctx)
        if p is None:
            _reply(sender, "Koi pending entry nahi hai. (DEMO DATA)")
            return
        try:
            if body == "1":
                ser = proposals.serialize(db, p)
                if not all(i["can_approve"] for i in ser["items"] if not i["dropped"]):
                    _reply(sender, "⚠️ Kuch entries pehle web par theek karni hain: "
                                   f"{get_settings().public_base_url.rstrip('/')}/p/{p.id}")
                    return
                result = proposals.approve(db, ctx, p.id, None, idempotency_key=message_sid)
                _reply(sender, whatsapp.approved_reply(result))
            else:
                proposals.reject(db, ctx, p.id, "Rejected on WhatsApp")
                _reply(sender, "❌ Reject kar diya. Ledger mein kuch nahi badla. (DEMO DATA)")
        except AppError as e:
            _reply(sender, f"⚠️ {e.message}")
