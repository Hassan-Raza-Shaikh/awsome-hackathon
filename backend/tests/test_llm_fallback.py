"""Bedrock first, Groq only when Bedrock fails (both stubbed; no network)."""
import json

import httpx
import pytest

from app.config import get_settings
from app.services import bedrock, groq, llm

TOOL_OUT = {"transactions": [{"customer_mention": "Bilal", "type": "PAYMENT", "amount": 500, "needs_clarification": False,
                              "evidence": "Bilal ne 500 diye"}], "unparsed": []}


@pytest.fixture()
def providers(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "bedrock_model_id", "us.anthropic.claude-haiku-4-5-20251001-v1:0")
    monkeypatch.setattr(s, "groq_api_key", "gsk_test")
    monkeypatch.setattr(s, "ai_primary", "bedrock")
    state = {"bedrock": "ok", "groq": "ok", "bedrock_calls": 0, "groq_calls": [], "bedrock_text": None, "groq_text": None}

    def fake_converse(**kw):
        state["bedrock_calls"] += 1
        if state["bedrock"] != "ok":
            raise bedrock.BedrockUnavailable(state["bedrock"])
        if "toolConfig" in kw:
            return {"output": {"message": {"content": [{"toolUse": {"input": TOOL_OUT}}]}}}
        return {"output": {"message": {"content": [{"text": state["bedrock_text"]}]}}}

    def fake_post(url, json=None, headers=None, timeout=None):
        state["groq_calls"].append({"url": url, "body": json, "headers": headers})
        if state["groq"] != "ok":
            return httpx.Response(429, text='{"error":"rate limited"}')
        if json.get("tools"):
            msg = {"tool_calls": [{"type": "function", "function": {"name": "record_proposals",
                                                                     "arguments": _dumps(TOOL_OUT)}}]}
        else:
            msg = {"content": state["groq_text"]}
        return httpx.Response(200, json={"choices": [{"message": msg}], "usage": {"prompt_tokens": 10, "completion_tokens": 5}})

    monkeypatch.setattr(bedrock, "converse", fake_converse)
    monkeypatch.setattr(groq.httpx, "post", fake_post)
    return state


def _dumps(o):
    return json.dumps(o)


def interpret(client, text="Bilal ne 500 diye"):
    return client.post("/api/interpret", json={"text": text})


def test_bedrock_answers_first_and_groq_is_not_called(client, providers):
    r = interpret(client)
    assert r.status_code == 200 and r.json()["provider"] == "bedrock"
    assert providers["groq_calls"] == []


def test_groq_takes_over_when_bedrock_fails(client, providers):
    providers["bedrock"] = "AccessDeniedException"
    r = interpret(client)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["provider"] == "groq" and body["items"][0]["match"]["name"] == "Bilal Hussain"
    call = providers["groq_calls"][0]
    assert call["url"].endswith("/chat/completions") and call["headers"]["Authorization"] == "Bearer gsk_test"
    assert call["body"]["tool_choice"] == {"type": "function", "function": {"name": "record_proposals"}}
    assert "0300" not in _dumps(call["body"])  # still no phone numbers to any model
    ev = client.get("/api/audit", params={"event_type": "PROPOSAL_CREATED", "limit": 1}).json()[0]
    assert ev["new_value"]["provider"] == "groq"


def test_both_down_is_503_with_reasons(client, providers):
    providers["bedrock"] = "ThrottlingException"
    providers["groq"] = "down"
    r = interpret(client)
    assert r.status_code == 503
    reason = r.json()["error"]["details"]["reason"]
    assert "bedrock" in reason and "groq" in reason


def test_groq_skipped_when_no_key(client, providers, monkeypatch):
    monkeypatch.setattr(get_settings(), "groq_api_key", "")
    providers["bedrock"] = "down"
    assert interpret(client).status_code == 503
    assert providers["groq_calls"] == []


def test_ai_primary_groq_flips_order(client, providers, monkeypatch):
    monkeypatch.setattr(get_settings(), "ai_primary", "groq")
    r = interpret(client)
    assert r.json()["provider"] == "groq" and providers["bedrock_calls"] == 0
    assert llm.order() == ["groq", "bedrock"]


def test_reminder_drafted_by_groq_fallback(client, ids, providers):
    providers["bedrock"] = "down"
    bal = client.get(f"/api/customers/{ids['Bilal Hussain']}").json()["balance"]
    providers["groq_text"] = f"Assalam o Alaikum Bilal bhai, aap ka Rs {bal:,} baqi hai. Shukriya! (DEMO)"
    d = client.post(f"/api/customers/{ids['Bilal Hussain']}/reminders/draft", json={}).json()
    assert d["drafted_by"] == "groq" and f"Rs {bal:,}" in d["draft_text"]


def test_shop_reports_providers(client, providers):
    s = client.get("/api/shop").json()
    assert s["ai_order"] == ["bedrock", "groq"] and s["groq_enabled"] and s["bedrock_enabled"]


def test_groq_key_cleanup_and_format_check():
    from app.config import Settings
    for raw in ['"gsk_abcdefghijklmnopqrstuvwx"', " gsk_abcdefghijklmnopqrstuvwx \n", "Bearer gsk_abcdefghijklmnopqrstuvwx"]:
        s = Settings(groq_api_key=raw)
        assert s.groq_api_key == "gsk_abcdefghijklmnopqrstuvwx" and s.groq_key_looks_valid
    assert not Settings(groq_api_key="sk-openai-key-by-mistake-123").groq_key_looks_valid
