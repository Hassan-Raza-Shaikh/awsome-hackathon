"""Interpret → approve flow with the Bedrock call stubbed (post-processing is what is under test)."""
import uuid

from app.services import bedrock
from tests.conftest import item


def bal(client, cid):
    return client.get(f"/api/customers/{cid}").json()["balance"]


def interpret(client, text):
    r = client.post("/api/interpret", json={"text": text})
    assert r.status_code == 200, r.text
    return r.json()


def test_g3_two_entries_with_ambiguous_ali(client, ids, fake_model):
    text = "Ali ne 500 diye aur Ahmed ne 1200 nahi 1500 ka saman udhaar liya"
    fake_model({"transactions": [
        item("Ali", "PAYMENT", 500, "Ali ne 500 diye"),
        item("Ahmed", "CREDIT", 1500, "Ahmed ne 1200 nahi 1500 ka saman udhaar liya",
             correction={"from": 1200, "to": 1500}),
    ], "unparsed": []})
    before = {n: bal(client, c) for n, c in ids.items()}
    p = interpret(client, text)
    assert p["ledger_changed"] is False and p["status"] == "PENDING"
    ali, ahmed = p["items"]
    assert ali["match"]["status"] == "AMBIGUOUS" and not ali["can_approve"]
    assert "CUSTOMER_AMBIGUOUS" in ali["warnings"]
    assert ahmed["match"]["name"] == "Ahmed Siddiqui" and ahmed["can_approve"]
    assert "SELF_CORRECTION_APPLIED" in ahmed["warnings"]
    # pending proposals never move balances
    assert {n: bal(client, c) for n, c in ids.items()} == before

    # cannot approve the ambiguous one
    r = client.post(f"/api/proposals/{p['proposal_id']}/approve", json={"item_indexes": [0, 1]})
    assert r.status_code == 409 and r.json()["error"]["code"] == "NOT_APPROVABLE"
    assert {n: bal(client, c) for n, c in ids.items()} == before

    # owner picks Ali Raza, then approves both
    r = client.patch(f"/api/proposals/{p['proposal_id']}",
                     json={"items": [{"index": 0, "customer_id": ids["Ali Raza"]}]})
    assert r.json()["items"][0]["can_approve"]
    key = str(uuid.uuid4())
    r1 = client.post(f"/api/proposals/{p['proposal_id']}/approve", json={"item_indexes": [0, 1], "idempotency_key": key})
    r2 = client.post(f"/api/proposals/{p['proposal_id']}/approve", json={"item_indexes": [0, 1], "idempotency_key": key})
    assert r1.status_code == 200 and r1.json()["status"] == "APPROVED"
    assert [x["transaction_id"] for x in r1.json()["posted"]] == [x["transaction_id"] for x in r2.json()["posted"]]
    assert bal(client, ids["Ali Raza"]) == before["Ali Raza"] - 500
    assert bal(client, ids["Ahmed Siddiqui"]) == before["Ahmed Siddiqui"] + 1500
    events = [e["event_type"] for e in client.get("/api/audit", params={"limit": 50}).json()
              if e["proposal_id"] == p["proposal_id"]]
    assert "PROPOSAL_EDITED" in events and "PROPOSAL_CREATED" in events and events.count("TXN_POSTED") == 2


def test_amount_not_in_text_blocks(client, fake_model):
    fake_model({"transactions": [item("Ali Raza", "PAYMENT", 1500, "Ali Raza ne 500 diye")], "unparsed": []})
    p = interpret(client, "Ali Raza ne 500 diye")
    it = p["items"][0]
    assert "AMOUNT_NOT_IN_TEXT" in it["warnings"] and not it["can_approve"]


def test_direction_unclear_needs_owner(client, ids, fake_model):
    fake_model({"transactions": [item("Ali Khan", "UNKNOWN", 500, "Ali Khan ko 500 diye", needs=True,
                                      reason="DIRECTION_UNCLEAR")], "unparsed": []})
    p = interpret(client, "Ali Khan ko 500 diye")
    it = p["items"][0]
    assert not it["can_approve"] and "DIRECTION_UNCLEAR" in it["warnings"]
    r = client.patch(f"/api/proposals/{p['proposal_id']}", json={"items": [{"index": 0, "type": "CREDIT"}]})
    assert r.json()["items"][0]["can_approve"]


def test_balance_statement_is_not_postable(client, fake_model):
    fake_model({"transactions": [item("Ahmed", "UNKNOWN", 1200, "Ahmed ka 1200 udhaar baqi hai", needs=True,
                                      reason="BALANCE_STATEMENT_NOT_TXN")], "unparsed": []})
    p = interpret(client, "Ahmed ka 1200 udhaar baqi hai")
    assert not p["items"][0]["can_approve"]
    assert "BALANCE_STATEMENT_NOT_TXN" in p["items"][0]["warnings"]


def test_unknown_customer_not_found(client, fake_model):
    fake_model({"transactions": [item("Zubair", "PAYMENT", 300, "Zubair ne 300 diye")], "unparsed": []})
    it = interpret(client, "Zubair ne 300 diye")["items"][0]
    assert it["match"]["status"] == "NOT_FOUND" and not it["can_approve"]


def test_honorific_and_word_amounts(client, fake_model):
    text = "Sana baji ne do hazaar diye aur Imran ne dhai hazaar ka ration liya"
    fake_model({"transactions": [
        item("Sana baji", "PAYMENT", 2000, "Sana baji ne do hazaar diye"),
        item("Imran", "CREDIT", 2500, "Imran ne dhai hazaar ka ration liya"),
    ], "unparsed": []})
    a, b = interpret(client, text)["items"]
    assert a["match"]["name"] == "Sana Tariq" and a["can_approve"]
    assert b["match"]["name"] == "Imran Shah" and b["can_approve"]


def test_urdu_script(client, fake_model):
    text = "علی رضا نے پانچ سو روپے دیے"
    fake_model({"transactions": [item("علی رضا", "PAYMENT", 500, text)], "unparsed": []})
    it = interpret(client, text)["items"][0]
    assert it["match"]["name"] == "Ali Raza" and it["can_approve"]


def test_past_correction_never_one_tap(client, fake_model):
    text = "pichli 5000 wali entry galat thi, 500 thi, Bilal ki"
    fake_model({"transactions": [item("Bilal", "ADJUSTMENT", 4500, text, needs=True,
                                      reason="CORRECTION_OF_PAST_ENTRY")], "unparsed": []})
    it = interpret(client, text)["items"][0]
    assert not it["can_approve"]


def test_missing_amount(client, fake_model):
    fake_model({"transactions": [item("Ahmed", "CREDIT", None, "Ahmed ne kuch saman liya", needs=True,
                                      reason="AMOUNT_MISSING")], "unparsed": []})
    p = interpret(client, "Ahmed ne kuch saman liya")
    it = p["items"][0]
    assert "AMOUNT_MISSING" in it["warnings"] and not it["can_approve"]
    r = client.patch(f"/api/proposals/{p['proposal_id']}", json={"items": [{"index": 0, "amount": 380}]})
    assert r.json()["items"][0]["can_approve"]


def test_chit_chat_has_no_items(client, fake_model):
    fake_model({"transactions": [], "unparsed": ["Assalam o alaikum, aaj mausam acha hai"]})
    p = interpret(client, "Assalam o alaikum, aaj mausam acha hai")
    assert p["items"] == [] and p["unparsed"]


def test_reject_changes_nothing(client, ids, fake_model):
    fake_model({"transactions": [item("Bilal", "CREDIT", 1200, "Bilal ne 1200 ka saman liya")], "unparsed": []})
    before = bal(client, ids["Bilal Hussain"])
    p = interpret(client, "Bilal ne 1200 ka saman liya")
    r = client.post(f"/api/proposals/{p['proposal_id']}/reject", json={"reason": "galat samjha"})
    assert r.json()["status"] == "REJECTED"
    assert bal(client, ids["Bilal Hussain"]) == before
    assert client.post(f"/api/proposals/{p['proposal_id']}/approve", json={}).status_code == 409


def test_invalid_output_retries_once_then_502(client, fake_model):
    fm = fake_model({"transactions": [{"oops": 1}], "unparsed": []})
    r = client.post("/api/interpret", json={"text": "Ali ne 500 diye"})
    assert r.status_code == 502 and r.json()["error"]["code"] == "AI_INVALID_OUTPUT"
    assert len(fm.calls) == 2


def test_retry_recovers(client, fake_model):
    fm = fake_model({"bad": True}, {"transactions": [item("Bilal", "PAYMENT", 500, "Bilal ne 500 diye")], "unparsed": []})
    r = client.post("/api/interpret", json={"text": "Bilal ne 500 diye"})
    assert r.status_code == 200 and len(fm.calls) == 2


def test_ai_down_is_503_and_manual_still_works(client, ids, fake_model):
    fake_model(bedrock.BedrockUnavailable("no creds"))
    r = client.post("/api/interpret", json={"text": "Ali ne 500 diye"})
    assert r.status_code == 503 and r.json()["error"]["code"] == "AI_UNAVAILABLE"
    r = client.post("/api/transactions", json={"customer_id": ids["Ali Raza"], "type": "PAYMENT", "amount": 100})
    assert r.status_code == 201


def test_empty_text(client):
    r = client.post("/api/interpret", json={"text": "   "})
    assert r.status_code == 400 and r.json()["error"]["code"] == "EMPTY_TEXT"


def test_no_phone_numbers_sent_to_model(client, fake_model):
    fm = fake_model({"transactions": [], "unparsed": []})
    interpret(client, "Bilal ne 500 diye")
    sent = str(fm.calls[0])
    assert "0300" not in sent and "Ali Raza" in sent
