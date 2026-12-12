"""Urdu-script and Roman-Urdu edge cases: every demo customer, spelling variants, numbers, export, undo."""
import csv
import io

import pytest

from app.services.matcher import Candidate, match, normalize
from app.services.numbers import extract_numbers
from scripts.seed import CUSTOMERS
from tests.conftest import item

DEMO = [Candidate(str(i), n, p, list(a)) for i, (n, p, a, _) in enumerate(CUSTOMERS)]
BY_NAME = {c.name: c.id for c in DEMO}

# How each demo customer is said in Urdu script (full name, then first name alone where it is unique).
URDU = {
    "Ali Raza": ["علی رضا", "علی بھائی", "علی بهائی"],
    "Ali Khan": ["علی خان", "علي خان"],
    "Ahmed Siddiqui": ["احمد صدیقی", "احمد", "أحمد صديقي", "صدیقی صاحب"],
    "Bilal Hussain": ["بلال حسین", "بلال", "بلال بھائی", "حسین"],
    "Sana Tariq": ["ثنا طارق", "ثناء طارق", "ثنا باجی", "ثناء"],
    "Imran Shah": ["عمران شاہ", "عمران شاه", "عمران"],
    "Muhammad Usman": ["محمد عثمان", "محمّد عثمان", "عثمان"],
    "Fatima Noor": ["فاطمہ نور", "فاطمه نور", "فاطمة", "فاطمہ"],
    "Kashif Mehmood": ["کاشف محمود", "كاشف محمود", "کاشف"],
    "Nadia Akram": ["نادیہ اکرم", "نادیه اکرم", "ناديہ", "نادیہ"],
    "Hamza Iqbal": ["حمزہ اقبال", "حمزه اقبال", "حمزا اقبال", "ہمزہ اقبال", "حمزة إقبال", "حمزہ",
                    "حمزه", "حمزا", "حمزہ بھائی", "اقبال صاحب", "ﺣﻤﺰﮦ ﺍﻗﺒﺎﻝ"],
    "Rubina Bibi": ["روبینہ بی بی", "روبینه بی بی", "روبینہ"],
}
ROMAN = {
    "Ali Raza": ["Ali Raza", "ali bhai"], "Ali Khan": ["Ali Khan"],
    "Ahmed Siddiqui": ["Ahmed", "Ahmad bhai", "Siddiqui"], "Bilal Hussain": ["Bilal", "Bilaal Hussain"],
    "Sana Tariq": ["Sana baji", "Sana Tariq"], "Imran Shah": ["Imran", "Imraan Shah"],
    "Muhammad Usman": ["Mohammad Usman", "Usman"], "Fatima Noor": ["Fatima", "Fatimah Noor"],
    "Kashif Mehmood": ["Kashif"], "Nadia Akram": ["Nadia", "Nadiya"],
    "Hamza Iqbal": ["Hamza", "Hamza Iqbal", "hamza bhai", "Iqbal sahab", "Humza Iqbal"],
    "Rubina Bibi": ["Rubina", "Rubina baji"],
}


def test_every_demo_customer_has_urdu_cases():
    assert set(URDU) == set(ROMAN) == {n for n, *_ in CUSTOMERS}


@pytest.mark.parametrize("name,said", [(n, s) for n, ss in {**URDU}.items() for s in ss]
                         + [(n, s) for n, ss in ROMAN.items() for s in ss])
def test_demo_customer_said_any_way(name, said):
    r = match(said, DEMO)
    assert r["status"] == "MATCHED", (said, r)
    assert r["name"] == name


@pytest.mark.parametrize("said", ["Ali", "علی", "علي", "Ali sahab", "علی صاحب"])
def test_two_alis_still_ask(said):
    r = match(said, DEMO)
    assert r["status"] == "AMBIGUOUS"
    assert {c["name"] for c in r["candidates"]} == {"Ali Raza", "Ali Khan"}


@pytest.mark.parametrize("said", ["Bilawal", "بلاول", "شاہد", "Zubair"])
def test_strangers_are_not_forced_onto_someone(said):
    assert match(said, DEMO)["status"] != "MATCHED" or match(said, DEMO)["why"]["confidence"] == "low"


def test_surname_only_matches_when_unique():
    r = match("اقبال", DEMO)
    assert r["name"] == "Hamza Iqbal" and r["why"]["method"] == "only_last_name"
    assert "surname" in r["why"]["text"]


def test_spelling_variants_normalise_the_same():
    assert {normalize(x) for x in ["حمزہ اقبال", "حمزه اقبال", "حمزة إقبال", "ہمزہ اقبال"]} == {"hamza iqbal"}


@pytest.mark.parametrize("text,amount", [
    ("paanch sau", 500), ("dedh hazaar", 1500), ("dhai hazar", 2500), ("saadhe teen sau", 350),
    ("پانچ سو", 500), ("ڈیڑھ ہزار", 1500), ("ڈیڑھ هزار", 1500), ("دو هزار", 2000), ("باره سو", 1200),
    ("چه سو", 600), ("۵۰۰ روپے", 500), ("١٢٠٠", 1200), ("ﮨﺰﺍﺭ روپے", 1000), ("sawa do sau", 225),
    ("paune do hazaar", 1750), ("پانچ سو پچاس", 550), ("1.5k", 1500),
])
def test_amounts_in_words_and_urdu_digits(text, amount):
    assert extract_numbers(text) == [amount]


def _interpret(client, text):
    r = client.post("/api/interpret", json={"text": text, "source": "TEXT"})
    assert r.status_code == 200, r.text
    return r.json()


def test_urdu_payment_saves_hands_free_then_undo_and_export(client, ids, fake_model, hands_free):
    cid = ids["Hamza Iqbal"]
    text = "حمزه اقبال نے پانچ سو روپے دیے"
    before = client.get(f"/api/customers/{cid}").json()["balance"]
    fake_model({"transactions": [item("حمزه اقبال", "PAYMENT", 500, text, note="نقد")], "unparsed": []})
    p = _interpret(client, text)
    it = p["items"][0]
    assert it["match"]["name"] == "Hamza Iqbal" and it["auto_posted"], it
    assert "AMOUNT_NOT_IN_TEXT" not in (it.get("warnings") or [])
    assert client.get(f"/api/customers/{cid}").json()["balance"] == before - 500

    body = client.get("/api/export/ledger.csv", params={"customer_id": cid}).content.decode("utf-8")
    last = list(csv.DictReader(io.StringIO(body[1:])))[-1]
    assert last["Customer"] == "Hamza Iqbal" and last["Note"] == "نقد" and last["Amount (Rs)"] == "500"

    tid = it["posted_transaction_id"]
    assert client.post(f"/api/transactions/{tid}/undo").status_code in (200, 201)
    assert client.get(f"/api/customers/{cid}").json()["balance"] == before
    client.post(f"/api/transactions/{tid}/undo")  # a second tap does not reverse twice
    assert client.get(f"/api/customers/{cid}").json()["balance"] == before


def test_amount_said_in_urdu_words_is_trusted(client, ids, fake_model, hands_free):
    text = "بلال نے ڈیڑھ هزار کا سامان ادھار لیا"
    fake_model({"transactions": [item("بلال", "CREDIT", 1500, text)], "unparsed": []})
    it = _interpret(client, text)["items"][0]
    assert it["match"]["name"] == "Bilal Hussain" and it["auto_posted"], it


def test_urdu_named_customer_round_trips(client, fake_model, hands_free):
    c = client.post("/api/customers", json={"name": "شاہد محمود", "notes": "DEMO DATA"}).json()
    text = "شاهد محمود نے دو سو کا سامان لیا"
    fake_model({"transactions": [item("شاهد محمود", "CREDIT", 200, text)], "unparsed": []})
    it = _interpret(client, text)["items"][0]
    assert it["match"]["customer_id"] == c["id"], it
    body = client.get("/api/export/customers.csv").content.decode("utf-8")
    assert "شاہد محمود" in body
