"""Ledger invariants from docs/03 and acceptance tests from docs/09. No AI involved."""
import uuid

import pytest


def bal(client, cid):
    return client.get(f"/api/customers/{cid}").json()["balance"]


def post(client, cid, type_, amount, key=None, **kw):
    return client.post("/api/transactions", json={"customer_id": cid, "type": type_, "amount": amount,
                                                  "idempotency_key": key, **kw})


def test_balance_equals_opening_plus_signed_entries(client, ids):
    for name, cid in ids.items():
        led = client.get(f"/api/customers/{cid}/ledger").json()
        signed = sum(e["signed_amount"] for e in led["entries"])
        assert led["closing_balance"] == led["opening_balance"] + signed == bal(client, cid), name
        # running balance is consistent line by line
        running = led["opening_balance"]
        for e in led["entries"]:
            running += e["signed_amount"]
            assert e["running_balance"] == running


def test_basic_credit_and_payment(client, ids):
    ahmed, ali = ids["Ahmed Siddiqui"], ids["Ali Raza"]
    b1, b2 = bal(client, ahmed), bal(client, ali)
    r = post(client, ahmed, "CREDIT", 1200)
    assert r.status_code == 201 and r.json()["new_balance"] == b1 + 1200
    r = post(client, ali, "PAYMENT", 500)
    assert r.status_code == 201 and r.json()["new_balance"] == b2 - 500


def test_duplicate_submit_posts_once(client, ids):
    cid = ids["Bilal Hussain"]
    before = bal(client, cid)
    key = str(uuid.uuid4())
    r1 = post(client, cid, "PAYMENT", 500, key)
    r2 = post(client, cid, "PAYMENT", 500, key)
    assert r1.status_code == 201 and r2.status_code == 200
    assert r1.json()["id"] == r2.json()["id"]
    assert bal(client, cid) == before - 500


@pytest.mark.parametrize("amount", [0, -5, 1.5, 9_999_999])
def test_bad_amounts_rejected(client, ids, amount):
    cid = ids["Bilal Hussain"]
    before = bal(client, cid)
    r = post(client, cid, "CREDIT", amount)
    assert r.status_code in (400, 422)
    assert bal(client, cid) == before


def test_adjustment_keeps_original(client, ids):
    cid = ids["Kashif Mehmood"]
    r = post(client, cid, "PAYMENT", 5000 if bal(client, cid) >= 5000 else 1000)
    orig = r.json()
    before = bal(client, cid)
    adj = client.post(f"/api/transactions/{orig['id']}/adjust",
                      json={"direction": "INCREASE", "amount": 500, "reason": "galat likha, DEMO"})
    assert adj.status_code == 201
    assert adj.json()["adjusts_txn_id"] == orig["id"]
    assert bal(client, cid) == before + 500
    entries = client.get(f"/api/customers/{cid}/ledger").json()["entries"]
    by_id = {e["id"]: e for e in entries}
    assert by_id[orig["id"]]["amount"] == orig["amount"]  # untouched
    assert by_id[adj.json()["id"]]["reason"] == "galat likha, DEMO"


def test_adjust_requires_reason(client, ids):
    r = post(client, ids["Bilal Hussain"], "CREDIT", 100)
    bad = client.post(f"/api/transactions/{r.json()['id']}/adjust",
                      json={"direction": "DECREASE", "amount": 50, "reason": ""})
    assert bad.status_code == 422


def test_cross_shop_customer_is_404(client, other_shop_customer):
    assert client.get(f"/api/customers/{other_shop_customer}").status_code == 404
    assert client.get(f"/api/customers/{other_shop_customer}/ledger").status_code == 404
    r = post(client, other_shop_customer, "CREDIT", 100)
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "NOT_FOUND"


def test_statement_matches_ledger(client, ids):
    cid = ids["Hamza Iqbal"]
    full = client.get(f"/api/customers/{cid}/ledger").json()
    st = client.get(f"/api/customers/{cid}/statement", params={"from": "2026-11-25", "to": "2030-01-01"}).json()
    assert st["label"] == "DEMO DATA"
    assert st["closing_balance"] == full["closing_balance"]
    assert st["opening_balance"] + st["totals"]["net_change"] == st["closing_balance"]


def test_dashboard_matches_customers(client):
    d = client.get("/api/dashboard/summary").json()
    custs = client.get("/api/customers").json()
    assert d["total_outstanding"] == sum(c["balance"] for c in custs if c["balance"] > 0)
    assert d["is_demo"] is True


def test_search_and_duplicate_name_warning(client):
    names = {c["name"] for c in client.get("/api/customers", params={"q": "ali"}).json()}
    assert {"Ali Raza", "Ali Khan"} <= names
    assert [c["name"] for c in client.get("/api/customers", params={"q": "0104"}).json()] == ["Bilal Hussain"]
    r = client.post("/api/customers", json={"name": "Ali Khan", "phone": "0300-0000199"})
    assert r.status_code == 201 and r.json()["warnings"] == ["DUPLICATE_NAME"]


def test_audit_records_posts(client, ids):
    post(client, ids["Nadia Akram"], "CREDIT", 230)
    ev = client.get("/api/audit", params={"limit": 1}).json()[0]
    assert ev["event_type"] == "TXN_POSTED" and ev["actor"] == "Rehman (owner)"


def test_seed_is_deterministic(client):
    a = {c["name"]: c["balance"] for c in client.get("/api/customers").json()}
    from scripts.seed import seed
    seed(reset=True)
    b = {c["name"]: c["balance"] for c in client.get("/api/customers").json()}
    assert a == b
    assert b["Ali Khan"] == 800
