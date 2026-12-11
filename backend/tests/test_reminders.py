from app.services import reminders


def test_template_fallback_contains_exact_balance(client, ids):
    r = client.post(f"/api/customers/{ids['Bilal Hussain']}/reminders/draft", json={"tone": "polite"})
    assert r.status_code == 200
    d = r.json()
    assert f"Rs {d['balance']:,}" in d["draft_text"] and d["draft_text"].endswith("(DEMO)")
    o = client.post(f"/api/reminders/{d['reminder_id']}/open", json={"final_text": d["draft_text"] + " 🙏"})
    assert o.json()["wa_link"].startswith("https://wa.me/923000000104?text=")
    events = [e["event_type"] for e in client.get("/api/audit", params={"limit": 2}).json()]
    assert events == ["REMINDER_OPENED", "REMINDER_DRAFTED"]


def test_ai_draft_with_wrong_number_is_replaced(client, ids, monkeypatch):
    monkeypatch.setattr(reminders, "ai_draft", lambda *a, **k: "Ali bhai aap ka Rs 9,999 baqi hai (DEMO)")
    d = client.post(f"/api/customers/{ids['Ali Raza']}/reminders/draft", json={}).json()
    assert d["drafted_by"] == "template" and f"Rs {d['balance']:,}" in d["draft_text"]


def test_check_draft():
    assert reminders.check_draft("Aap ka Rs 2,300 baqi hai (DEMO)", 2300)
    assert not reminders.check_draft("Aap ka Rs 2,300 aur Rs 500 (DEMO)", 2300)
    assert not reminders.check_draft("Aap ka Rs 2300 baqi hai", 2300)


def test_whatsapp_card_never_offers_1_when_ambiguous():
    from app.services.whatsapp import approve_card
    p = {"proposal_id": "abc", "items": [
        {"index": 0, "type": "PAYMENT", "amount": 500, "customer_mention": "Ali", "warnings": ["CUSTOMER_AMBIGUOUS"],
         "can_approve": False, "correction": None,
         "match": {"status": "AMBIGUOUS", "candidates": [{"name": "Ali Raza"}, {"name": "Ali Khan"}]}},
    ]}
    card = approve_card(p, "https://x.test")
    assert "Reply 1" not in card and "https://x.test/p/abc" in card
    p["items"][0].update(can_approve=True, match={"status": "MATCHED", "name": "Ali Raza"}, warnings=[])
    assert "Reply 1 = approve" in approve_card(p, "https://x.test")


def test_stt_failure_keeps_recording(client, monkeypatch):
    from app.errors import AppError
    from app.services import stt

    def boom(*a, **k):
        raise AppError(503, "STT_UNAVAILABLE", "model could not load")
    monkeypatch.setattr(stt, "transcribe", boom)
    r = client.post("/api/stt", files={"audio": ("v.webm", b"\x1aE\xdf\xa3fake", "audio/webm")})
    assert r.status_code == 503
    body = r.json()["error"]
    assert body["code"] == "STT_UNAVAILABLE" and body["details"]["audio_s3_key"].startswith("voice/")


def test_stt_success_path(client, monkeypatch):
    from app.services import stt
    seen = {}

    def fake(data, ctype, hints, language=None):
        seen.update(n=len(data), ctype=ctype, hints=hints, language=language)
        return stt.Transcript(text="Ali Raza ne 500 diye", language="ur", duration_s=2.0)
    monkeypatch.setattr(stt, "transcribe", fake)
    r = client.post("/api/stt", files={"audio": ("v.ogg", b"OggS" + b"0" * 100, "audio/ogg")}, data={"lang": "en-IN"})
    assert r.status_code == 200 and r.json()["transcript"] == "Ali Raza ne 500 diye"
    assert seen["language"] == "en" and isinstance(r.json()["server_ms"], int)
    assert r.json()["audio_s3_key"].endswith(".ogg") and "Ali Raza" in seen["hints"]


def test_stt_cut_off_recording_is_422_not_500(client, monkeypatch):
    """A tiny/cut-off browser recording makes PyAV raise; the user gets a clear 'record again'."""
    from app.services import stt

    InvalidDataError = type("InvalidDataError", (ValueError,), {"__module__": "av.error"})

    class Model:
        def transcribe(self, *a, **k):
            raise InvalidDataError("Invalid data found when processing input")
    monkeypatch.setattr(stt, "_get_model", lambda: Model())
    r = client.post("/api/stt", files={"audio": ("v.webm", b"\x1aE\xdf\xa3\x00\x00\x00\x00", "audio/webm")})
    assert r.status_code == 422
    body = r.json()["error"]
    assert body["code"] == "AUDIO_UNREADABLE" and "record again" in body["message"]
    assert body["details"]["audio_s3_key"].startswith("voice/")


def test_stt_other_errors_still_raise(monkeypatch):
    import pytest
    from app.services import stt

    class Model:
        def transcribe(self, *a, **k):
            raise RuntimeError("boom")
    monkeypatch.setattr(stt, "_get_model", lambda: Model())
    with pytest.raises(RuntimeError):
        stt.transcribe(b"x", "audio/webm")


def test_whisper_auto_detects_by_default_with_greedy_decoding(monkeypatch):
    from app.services import stt
    calls = []

    class Info:
        language, duration = "ur", 1.5

    class Model:
        def transcribe(self, path, **k):
            calls.append(k)
            return iter([type("S", (), {"text": " علی نے پانچ سو دیے "})()]), Info()
    monkeypatch.setattr(stt, "_get_model", lambda: Model())
    t = stt.transcribe(b"x", "audio/webm", ["Ali Raza"])
    assert t.text == "علی نے پانچ سو دیے" and len(calls) == 1
    assert calls[0]["language"] is None and calls[0]["beam_size"] == 1  # auto-detect, one pass

    calls.clear()
    stt.transcribe(b"x", "audio/webm", [], "en")  # the toggle forces a language
    assert calls[0]["language"] == "en" and len(calls) == 1


def test_auto_detect_retries_in_urdu_when_hindi_script_comes_back(monkeypatch):
    from app.services import stt
    calls = []

    class Model:
        def transcribe(self, path, **k):
            calls.append(k["language"])
            info = type("I", (), {"language": k["language"] or "hi", "duration": 1.0})()
            text = "अली ने पांच सौ दिए" if k["language"] is None else "علی نے پانچ سو دیے"
            return iter([type("S", (), {"text": text})()]), info
    monkeypatch.setattr(stt, "_get_model", lambda: Model())
    assert stt.transcribe(b"x", "audio/webm", []).text == "علی نے پانچ سو دیے"
    assert calls == [None, "ur"]
