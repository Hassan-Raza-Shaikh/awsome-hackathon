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


def warm_up() -> None:
    """Load the model in the background at startup so the first voice note is not slow."""
    import logging
    import threading

    def run():
        try:
            _get_model()
            logging.getLogger("udhaaros.stt").info("whisper model %s loaded", get_settings().whisper_model)
        except Exception as e:  # noqa: BLE001
            logging.getLogger("udhaaros.stt").warning("whisper warm-up failed: %s", e)
    if available():
        threading.Thread(target=run, daemon=True).start()


def available() -> bool:
    try:
        import faster_whisper  # noqa: F401
    except ImportError:
        return False
    return True


def _has_devanagari(s: str) -> bool:
    return any("ऀ" <= ch <= "ॿ" for ch in s)


def transcribe(audio_bytes: bytes, content_type: str, hint_words: list[str] | None = None,
               language: str | None = None) -> Transcript:
    model = _get_model()
    s = get_settings()
    prompt = "Udhaar khata. " + ", ".join((hint_words or [])[:40]) + \
             ". udhaar, jama, saman, diye, liya, hazaar, sau, rupay."
    suffix = "." + (content_type.split("/")[-1].split(";")[0] if content_type else "bin")
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(audio_bytes)
        path = f.name
    try:
        def run(lang):
            segs, info = model.transcribe(path, language=lang, initial_prompt=prompt,
                                          beam_size=max(1, s.whisper_beam_size), vad_filter=True,
                                          condition_on_previous_text=False)
            return " ".join(seg.text.strip() for seg in segs).strip(), info

        lang = language or s.whisper_language or None
        try:
            text, info = run(lang)
        except Exception as e:  # noqa: BLE001
            # PyAV raises on empty or cut-off recordings (e.g. an 8-byte .webm). That is the
            # user's recording, not a server fault, so ask them to record again.
            if type(e).__module__.startswith("av"):
                raise AppError(422, "AUDIO_UNREADABLE",
                               "That recording was too short or got cut off. Please record again.",
                               {"reason": str(e)[:200]}) from e
            raise
        if not lang and (_has_devanagari(text) or info.language not in ("ur", "en", "hi", "pa")):
            text, info = run("ur")
        return Transcript(text=text, language=info.language, duration_s=getattr(info, "duration", None))
    finally:
        os.unlink(path)
