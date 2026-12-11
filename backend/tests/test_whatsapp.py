"""WhatsApp webhook: signature check, owner-only, approve card, "1"/"2" replies (Twilio stubbed)."""
import pytest

from app.config import get_settings
from app.services import whatsapp
from tests.conftest import item

OWNER = "whatsapp:+923000000999"


@pytest.fixture()
def wa(client, monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "owner_whatsapp", OWNER)
    sent = []
    monkeypatch.setattr(whatsapp, "valid_signature", lambda url, params, sig: sig == "good")
    monkeypatch.setattr(whatsapp, "send", lambda to, body: sent.append((to, body)) or "SM1")
    return sent


def hook(client, body, sid="SM100", sender=OWNER, sig="good"):
    return client.post("/api/webhooks/whatsapp", data={"From": sender, "Body": body, "NumMedia": "0", "MessageSid": sid},
                       headers={"X-Twilio-Signature": sig})


def bal(client, cid):
    return client.get(f"/api/customers/{cid}").json()["balance"]


def test_bad_signature_is_403(client, wa):
    assert hook(client, "hi", sig="bad").status_code == 403
    assert wa == []


def test_other_senders_ignored(client, wa, fake_model):
    fm = fake_model({"transactions": [], "unparsed": []})
    r = hook(client, "Bilal ne 500 diye", sender="whatsapp:+923001112222")
    assert r.status_code == 200 and wa == [] and fm.calls == []


def test_text_then_approve_with_1_posts_once(client, ids, wa, fake_model):
    fake_model({"transactions": [item("Bilal", "PAYMENT", 500, "Bilal ne 500 diye")], "unparsed": []})
    before = bal(client, ids["Bilal Hussain"])
    hook(client, "Bilal ne 500 diye")
    card = wa[-1][1]
    assert "Reply 1 = approve" in card and "Bilal Hussain" in card and "(DEMO DATA)" in card
    hook(client, "1", sid="SM200")
    hook(client, "1", sid="SM200")  # Twilio retry / double tap
    assert bal(client, ids["Bilal Hussain"]) == before - 500
    assert "naya balance" in wa[-2][1]


def test_ambiguous_never_approved_by_1(client, ids, wa, fake_model):
    fake_model({"transactions": [item("Ali", "PAYMENT", 500, "Ali ne 500 diye")], "unparsed": []})
    before = {n: bal(client, c) for n, c in ids.items()}
    hook(client, "Ali ne 500 diye")
    assert "Reply 1" not in wa[-1][1] and "/p/" in wa[-1][1]
    hook(client, "1", sid="SM300")
    assert "web par theek" in wa[-1][1]
    assert {n: bal(client, c) for n, c in ids.items()} == before


def test_reply_2_rejects(client, ids, wa, fake_model):
    fake_model({"transactions": [item("Bilal", "CREDIT", 1200, "Bilal ne 1200 ka saman liya")], "unparsed": []})
    before = bal(client, ids["Bilal Hussain"])
    hook(client, "Bilal ne 1200 ka saman liya")
    hook(client, "2", sid="SM400")
    assert "Reject" in wa[-1][1] and bal(client, ids["Bilal Hussain"]) == before
