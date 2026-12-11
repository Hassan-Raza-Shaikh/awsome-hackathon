"""Golden cases G1–G14 (docs/05) against the REAL Bedrock model.

    pytest -m bedrock

Skipped when BEDROCK_MODEL_ID is not configured. Expected output is after post-processing,
using the seed data in docs/demo-data.md.
"""
import pytest

from app.config import get_settings

pytestmark = [
    pytest.mark.bedrock,
    pytest.mark.skipif(not get_settings().bedrock_model_id, reason="BEDROCK_MODEL_ID not set"),
]


def run(client, text):
    r = client.post("/api/interpret", json={"text": text})
    assert r.status_code == 200, r.text
    return r.json()["items"], r.json()["unparsed"]


def one(items):
    assert len(items) == 1, items
    return items[0]


def test_g1(client):
    it = one(run(client, "Ali Raza ne 500 diye")[0])
    assert (it["type"], it["amount"], it["match"].get("name"), it["can_approve"]) == ("PAYMENT", 500, "Ali Raza", True)


def test_g2(client):
    it = one(run(client, "Ahmed ne 1200 ka saman udhaar liya")[0])
    assert (it["type"], it["amount"], it["match"].get("name")) == ("CREDIT", 1200, "Ahmed Siddiqui")


def test_g3(client):
    items, _ = run(client, "Ali ne 500 diye aur Ahmed ne 1200 ka saman liya")
    assert len(items) == 2
    assert items[0]["match"]["status"] == "AMBIGUOUS"
    assert (items[1]["type"], items[1]["amount"], items[1]["match"].get("name")) == ("CREDIT", 1200, "Ahmed Siddiqui")


def test_g4(client):
    it = one(run(client, "Bilal ne 1200 nahi 1500 ka saman liya")[0])
    assert (it["type"], it["amount"]) == ("CREDIT", 1500)
    assert it["correction"] == {"from": 1200, "to": 1500}


def test_g5(client):
    it = one(run(client, "Bilal ne baara sau... nahi nahi pandrah sau jama karwaye")[0])
    assert (it["type"], it["amount"]) == ("PAYMENT", 1500)
    assert it["correction"] == {"from": 1200, "to": 1500}


def test_g6(client):
    it = one(run(client, "Ali ko 500 diye")[0])
    assert it["type"] == "UNKNOWN" and not it["can_approve"]


def test_g7(client):
    items, _ = run(client, "Ahmed ka 1200 udhaar baqi hai")
    assert all(not i["can_approve"] for i in items)


def test_g8(client):
    it = one(run(client, "Zubair ne 300 diye")[0])
    assert (it["type"], it["amount"], it["match"]["status"]) == ("PAYMENT", 300, "NOT_FOUND")


def test_g9(client):
    items, _ = run(client, "Sana baji ne do hazaar diye aur Imran ne dhai hazaar ka ration liya")
    assert [(i["type"], i["amount"]) for i in items] == [("PAYMENT", 2000), ("CREDIT", 2500)]
    assert items[0]["match"].get("name") == "Sana Tariq"


def test_g10(client):
    it = one(run(client, "Ahmed ne kuch saman liya")[0])
    assert it["amount"] is None and not it["can_approve"]


def test_g11(client):
    items, _ = run(client, "pichli 5000 wali entry galat thi, 500 thi, Bilal ki")
    assert all(not i["can_approve"] for i in items)


def test_g12(client):
    items, unparsed = run(client, "Assalam o alaikum, aaj mausam acha hai")
    assert items == [] and unparsed


def test_g13(client):
    it = one(run(client, "علی رضا نے پانچ سو روپے دیے")[0])
    assert (it["type"], it["amount"], it["match"].get("name")) == ("PAYMENT", 500, "Ali Raza")


def test_g14(client):
    items, _ = run(client, "Ahmed paid 750 and took 2 kg cheeni on credit for 400")
    assert sorted((i["type"], i["amount"]) for i in items) == [("CREDIT", 400), ("PAYMENT", 750)]
    assert {i["match"].get("name") for i in items} == {"Ahmed Siddiqui"}
