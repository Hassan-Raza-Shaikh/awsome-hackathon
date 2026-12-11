from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.context import Context, get_context
from app.db import get_db
from app.errors import AppError, not_found
from app.services import ledger_service, storage, stt

router = APIRouter(tags=["voice"])
MAX_BYTES = 5 * 1024 * 1024  # ~2 min of compressed voice


@router.post("/stt")
async def speech_to_text(audio: UploadFile = File(...), db: Session = Depends(get_db),
                         ctx: Context = Depends(get_context)):
    data = await audio.read()
    if not data:
        raise AppError(400, "EMPTY_AUDIO", "No audio received")
    if len(data) > MAX_BYTES:
        raise AppError(413, "AUDIO_TOO_LONG", "Keep voice notes under 2 minutes")
    ctype = audio.content_type or "audio/webm"
    key = storage.put_audio(data, ctype)  # S3 first, so the recording can be replayed next to the text
    names = [r["name"] for r in ledger_service.customer_rows(db, ctx.shop_id)]
    try:
        t = stt.transcribe(data, ctype, names)
    except AppError as e:
        e.details = {**e.details, "audio_s3_key": key}  # the recording is kept even if transcription fails
        raise
    return {"transcript": t.text, "audio_s3_key": key, "language": t.language, "duration_s": t.duration_s}


@router.get("/audio/{key:path}")
def local_audio(key: str):
    """Dev-only playback when S3 is not configured."""
    p = storage.local_path(key)
    if p is None:
        raise not_found("Audio")
    return FileResponse(p)
