"""Speech-to-text with Whisper (faster-whisper). Amazon Transcribe does not list Urdu,
so this is the one file to swap if that changes."""
import os
import tempfile
from dataclasses import dataclass

from app.config import get_settings
from app.errors import AppError

_model = None


@dataclass
class Transcript:
    text: str
    language: str | None
    duration_s: float | None


def _get_model():
    global _model
    if _model is None:
        try:
            from faster_whisper import WhisperModel
        except ImportError as e:
            raise AppError(503, "STT_UNAVAILABLE",
                           "Speech-to-text is not installed on the server. Type the entry instead.") from e
        try:
            _model = WhisperModel(get_settings().whisper_model, device="cpu", compute_type="int8")
        except Exception as e:  # weights not downloadable / not on disk
            raise AppError(503, "STT_UNAVAILABLE",
                           "The speech-to-text model could not be loaded on the server. Type the entry instead.",
                           {"reason": str(e)[:300]}) from e
    return _model


def available() -> bool:
    try:
        import faster_whisper  # noqa: F401
    except ImportError:
        return False
    return True


def _has_devanagari(s: str) -> bool:
    return any("ऀ" <= ch <= "ॿ" for ch in s)


def transcribe(audio_bytes: bytes, content_type: str, hint_words: list[str] | None = None) -> Transcript:
    model = _get_model()
    prompt = "Udhaar khata. " + ", ".join((hint_words or [])[:40]) + \
             ". udhaar, jama, saman, diye, liya, hazaar, sau, rupay."
    suffix = "." + (content_type.split("/")[-1].split(";")[0] if content_type else "bin")
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(audio_bytes)
        path = f.name
    try:
        def run(lang):
            segs, info = model.transcribe(path, language=lang, initial_prompt=prompt, beam_size=5,
                                          vad_filter=True)
            return " ".join(s.text.strip() for s in segs).strip(), info

        text, info = run(None)
        if _has_devanagari(text) or (info.language not in ("ur", "en", "hi", "pa")):
            text, info = run("ur")
        return Transcript(text=text, language=info.language, duration_s=getattr(info, "duration", None))
    finally:
        os.unlink(path)
