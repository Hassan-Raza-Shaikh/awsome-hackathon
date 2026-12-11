"""CSV exports open cleanly in Excel and match the ledger."""
import csv
import io

from tests.conftest import item


def rows(resp):
    assert resp.status_code == 200 and resp.headers["content-type"].startswith("text/csv")
    body = resp.content.decode("utf-8")
    assert body.startswith("﻿")  # BOM so Excel reads Urdu correctly
    return list(csv.DictReader(io.StringIO(body[1:])))


def test_customers_csv_balances_match(client, ids):
    r = client.get("/api/export/customers.csv")
    assert "attachment" in r.headers["content-disposition"]
    data = rows(r)
    api = {c["name"]: c["balance"] for c in client.get("/api/customers").json()}
    assert {d["Customer"]: int(d["Balance (Rs)"]) for d in data} == api
    assert [int(d["Balance (Rs)"]) for d in data] == sorted(api.values(), reverse=True)
    assert {d["Status"] for d in data} <= {"Overdue", "Active", "Settled"}


def test_ledger_csv_running_balance_and_reason(client, ids, fake_model, hands_free):
    fake_model({"transactions": [item("Ahmed", "CREDIT", 700, "Ahmed ne 700 ka saman liya")], "unparsed": []})
    client.post("/api/interpret", json={"text": "Ahmed ne 700 ka saman liya"})
    cid = ids["Ahmed Siddiqui"]
    data = rows(client.get("/api/export/ledger.csv", params={"customer_id": cid}))
    assert data and all(d["Customer"] == "Ahmed Siddiqui" for d in data)
    assert int(data[-1]["Balance after (Rs)"]) == client.get(f"/api/customers/{cid}").json()["balance"]
    last = data[-1]
    assert last["Saved automatically"] == "Yes" and last["Why this customer"] and last["Amount (Rs)"] == "700"

    everyone = rows(client.get("/api/export/ledger.csv"))
    assert len({d["Customer"] for d in everyone}) > 3
    assert [d["Date"] for d in everyone] == sorted(d["Date"] for d in everyone)


def test_ledger_csv_date_range(client):
    everyone = rows(client.get("/api/export/ledger.csv"))
    day = everyone[len(everyone) // 2]["Date"][:10]
    one_day = rows(client.get("/api/export/ledger.csv", params={"from": day, "to": day}))
    assert one_day and all(d["Date"].startswith(day) for d in one_day)


def test_formula_injection_is_neutralised(client):
    c = client.post("/api/customers", json={"name": "=HYPERLINK(\"http://x\")", "notes": "DEMO DATA"}).json()
    client.post("/api/transactions", json={"customer_id": c["id"], "type": "CREDIT", "amount": 100, "note": "+cmd"})
    cust = {d["Customer"] for d in rows(client.get("/api/export/customers.csv"))}
    assert "'=HYPERLINK(\"http://x\")" in cust
    led = rows(client.get("/api/export/ledger.csv", params={"customer_id": c["id"]}))
    assert led[0]["Note"] == "'+cmd" and led[0]["Change to balance (Rs)"] == "100"


def test_other_shop_customer_is_404(client, other_shop_customer):
    r = client.get("/api/export/ledger.csv", params={"customer_id": other_shop_customer})
    assert r.status_code == 404
