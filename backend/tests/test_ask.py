def ask(client, text):
    return client.post("/api/ask", json={"text": text}).json()


def test_balance_question_answered_from_ledger(client, ids):
    bal = client.get(f"/api/customers/{ids['Bilal Hussain']}").json()["balance"]
    r = ask(client, "Bilal ka kitna udhaar baqi hai?")
    assert r["is_question"] and r["answers"][0]["name"] == "Bilal Hussain" and r["answers"][0]["balance"] == bal


def test_ambiguous_question_lists_both_alis(client):
    r = ask(client, "Ali ka kitna baqi hai")
    assert r["answers"][0]["status"] == "AMBIGUOUS" and len(r["answers"][0]["candidates"]) == 2


def test_total_question(client):
    r = ask(client, "kul kitna udhaar baqi hai?")
    custs = client.get("/api/customers").json()
    assert r["total_outstanding"] == sum(c["balance"] for c in custs if c["balance"] > 0)


def test_entries_are_not_questions(client):
    assert not ask(client, "Ali ne 500 diye")["is_question"]
    assert not ask(client, "Sana baji ne do hazaar diye")["is_question"]
