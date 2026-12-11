import asyncio
import logging
import time

from fastapi import APIRouter, Depends, File, Form, UploadFile
from starlette.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.context import Context, get_context
from app.db import get_db
from app.errors import AppError, not_found
from app.services import ledger_service, storage, stt

router = APIRouter(tags=["voice"])
MAX_BYTES = 5 * 1024 * 1024  # ~2 min of compressed voice


@router.post("/stt")
async def speech_to_text(audio: UploadFile = File(...), lang: str | None = Form(None),
                         db: Session = Depends(get_db), ctx: Context = Depends(get_context)):
    data = await audio.read()
    if not data:
        raise AppError(400, "EMPTY_AUDIO", "No audio received")
    if len(data) > MAX_BYTES:
        raise AppError(413, "AUDIO_TOO_LONG", "Keep voice notes under 2 minutes")
    ctype = audio.content_type or "audio/webm"
    names = [r["name"] for r in ledger_service.customer_rows(db, ctx.shop_id)]
    language = {"ur": "ur", "ur-PK": "ur", "en": "en", "en-IN": "en"}.get(lang or "", None)
    t0 = time.perf_counter()
    # Save to S3 and transcribe at the same time, off the event loop, so neither waits for the other.
    save = asyncio.ensure_future(run_in_threadpool(storage.put_audio, data, ctype))
    try:
        t = await run_in_threadpool(stt.transcribe, data, ctype, names, language)
    except AppError as e:
        e.details = {**e.details, "audio_s3_key": await save}  # the recording is kept even if transcription fails
        raise
    key = await save
    ms = int((time.perf_counter() - t0) * 1000)
    logging.getLogger("udhaaros.stt").info("stt bytes=%d audio_s=%s ms=%d", len(data), t.duration_s, ms)
    return {"transcript": t.text, "audio_s3_key": key, "language": t.language, "duration_s": t.duration_s,
            "server_ms": ms}


@router.get("/audio/{key:path}")
def local_audio(key: str):
    """Dev-only playback when S3 is not configured."""
    p = storage.local_path(key)
    if p is None:
        raise not_found("Audio")
    return FileResponse(p)
