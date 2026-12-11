"""Hands-free mode: certain entries save themselves, unsure ones wait, every save has a reason and Undo."""
from tests.conftest import item


def interpret(client, text):
    r = client.post("/api/interpret", json={"text": text, "source": "TEXT"})
    assert r.status_code == 200, r.text
    return r.json()


def bal(client, cid):
    return client.get(f"/api/customers/{cid}").json()["balance"]


def test_certain_entries_save_unsure_wait(client, ids, fake_model, hands_free):
    text = "Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya"
    fake_model({"transactions": [
        item("Ali", "PAYMENT", 500, "Ali ne 500 diye"),
        item("Ahmed", "CREDIT", 1500, "Ahmed ne 1200 nahi 1500 ka saman udhaar liya",
             correction={"from": 1200, "to": 1500}),
    ], "unparsed": []})
    before = bal(client, ids["Ahmed Siddiqui"])
    p = interpret(client, text)
    ali, ahmed = p["items"]
    # Ahmed is certain: saved with no tap, with the reason recorded
    assert ahmed["auto_posted"] and ahmed["posted_transaction_id"]
    assert bal(client, ids["Ahmed Siddiqui"]) == before + 1500
    assert ahmed["match"]["why"]["confidence"] == "high" and ahmed["match"]["why"]["text"]
    # Two Alis: waits for the owner, and says who it could be
    assert ali["match"]["status"] == "AMBIGUOUS" and not ali["posted_transaction_id"]
    assert "Ali Raza" in ali["match"]["why"]["text"] and "Ali Khan" in ali["match"]["why"]["text"]
    assert p["status"] == "PARTIALLY_APPROVED"
    # the audit event for the auto save carries the reason
    ev = client.get("/api/audit", params={"event_type": "TXN_POSTED", "limit": 1}).json()[0]
    assert ev["new_value"]["auto"] is True and ev["new_value"]["why"]["method"]


def test_choosing_once_is_remembered(client, ids, fake_model, hands_free):
    fake_model({"transactions": [item("Ali", "PAYMENT", 500, "Ali ne 500 diye")], "unparsed": []})
    p = interpret(client, "Ali ne 500 diye")
    assert p["items"][0]["match"]["status"] == "AMBIGUOUS"
    r = client.patch(f"/api/proposals/{p['proposal_id']}", json={"items": [{"index": 0, "customer_id": ids["Ali Khan"]}]})
    why = r.json()["items"][0]["match"]["why"]
    assert why["method"] == "owner_choice" and "Next time" in why["text"]

    # next time "Ali" goes to Ali Khan by itself, and says why
    before = bal(client, ids["Ali Khan"])
    p2 = interpret(client, "Ali ne 500 diye")
    it = p2["items"][0]
    assert it["match"]["name"] == "Ali Khan" and it["auto_posted"]
    assert it["match"]["why"]["method"] == "learned" and "Ali Raza" in it["match"]["why"]["text"]
    assert bal(client, ids["Ali Khan"]) == before - 500

    # choosing the other Ali moves the memory, so the two never both claim "ali"
    fake_model({"transactions": [item("Ali", "PAYMENT", 200, "Ali ne 200 diye", needs=True, reason="AMOUNT_UNCLEAR")], "unparsed": []})
    p3 = interpret(client, "Ali ne 200 diye")
    client.patch(f"/api/proposals/{p3['proposal_id']}", json={"items": [{"index": 0, "customer_id": ids["Ali Raza"]}]})
    aliases = {c["name"]: c["aliases"] for c in client.get("/api/customers").json()}
    assert "ali" in aliases["Ali Raza"] and "ali" not in aliases["Ali Khan"]


def test_fuzzy_and_adjustments_never_auto_save(client, ids, fake_model, hands_free):
    fake_model({"transactions": [item("Zubairr", "CREDIT", 300, "Zubairr ne 300 ka saman liya")], "unparsed": []})
    p = interpret(client, "Zubairr ne 300 ka saman liya")
    it = p["items"][0]
    assert not it["auto_posted"] and not it["posted_transaction_id"] and p["status"] == "PENDING"


def test_undo_reverses_once_and_keeps_history(client, ids, fake_model, hands_free):
    fake_model({"transactions": [item("Ahmed", "CREDIT", 700, "Ahmed ne 700 ka saman liya")], "unparsed": []})
    cid = ids["Ahmed Siddiqui"]
    before = bal(client, cid)
    p = interpret(client, "Ahmed ne 700 ka saman liya")
    tid = p["items"][0]["posted_transaction_id"]
    assert bal(client, cid) == before + 700
    r1 = client.post(f"/api/transactions/{tid}/undo")
    r2 = client.post(f"/api/transactions/{tid}/undo")
    assert r1.status_code == 201 and r2.status_code == 200 and r1.json()["id"] == r2.json()["id"]
    assert bal(client, cid) == before
    assert client.get(f"/api/proposals/{p['proposal_id']}").json()["items"][0]["undone"] is True
    entries = client.get(f"/api/customers/{cid}/ledger").json()["entries"]
    assert [e["type"] for e in entries[-2:]] == ["CREDIT", "ADJUSTMENT"]  # original kept


def test_review_mode_still_available(client, ids, fake_model):
    fake_model({"transactions": [item("Ahmed", "CREDIT", 700, "Ahmed ne 700 ka saman liya")], "unparsed": []})
    p = interpret(client, "Ahmed ne 700 ka saman liya")
    assert p["status"] == "PENDING" and not p["items"][0]["posted_transaction_id"]


def test_whatsapp_card_says_saved():
    from app.services.whatsapp import approve_card
    p = {"proposal_id": "p1", "items": [
        {"customer_mention": "Ahmed", "match": {"status": "MATCHED", "name": "Ahmed Siddiqui"}, "type": "CREDIT",
         "amount": 700, "warnings": [], "can_approve": False, "posted_transaction_id": "t1"}]}
    card = approve_card(p, "http://x")
    assert "save ho gaya" in card and "Undo" in card and "Reply 1" not in card


def test_seeded_nickname_reason_is_not_called_learned(client, ids, fake_model, hands_free):
    # seed gives Bilal Hussain the nickname "bilal"; the owner never chose it
    fake_model({"transactions": [item("Bilal", "CREDIT", 300, "Bilal ne 300 ka saman liya")], "unparsed": []})
    it = interpret(client, "Bilal ne 300 ka saman liya")["items"][0]
    assert it["match"]["why"]["method"] == "alias"
    assert it["match"]["why"]["text"].startswith("“Bilal” is saved as a nickname for Bilal Hussain")
    assert "Last time" not in it["match"]["why"]["text"]


def test_saved_nickname_still_picks_when_a_second_bilal_exists(client, ids, fake_model, hands_free):
    client.post("/api/customers", json={"name": "Bilal Ahmed", "phone": "0300-0000199", "notes": "DEMO DATA"})
    fake_model({"transactions": [item("Bilal", "CREDIT", 300, "Bilal ne 300 ka saman liya")], "unparsed": []})
    it = interpret(client, "Bilal ne 300 ka saman liya")["items"][0]
    # "bilal" is the owner's nickname for Bilal Hussain, so it is used, and the other Bilal is named in the reason
    assert it["match"]["name"] == "Bilal Hussain" and it["auto_posted"]
    assert "Also considered: Bilal Ahmed" in it["match"]["why"]["text"]
