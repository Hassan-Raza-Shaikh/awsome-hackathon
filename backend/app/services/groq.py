"""Groq chat-completions client (OpenAI-compatible). Fallback when Amazon Bedrock is unavailable."""
import json
import logging
import time

import httpx

from app.config import get_settings

log = logging.getLogger("udhaaros.groq")
USAGE = {"calls": 0, "input_tokens": 0, "output_tokens": 0, "total_latency_ms": 0}


class GroqUnavailable(Exception):
    pass


def configured() -> bool:
    return bool(get_settings().groq_api_key)


def chat(messages: list[dict], *, tools: list[dict] | None = None, tool_choice: dict | None = None,
         temperature: float = 0, max_tokens: int = 1000) -> dict:
    s = get_settings()
    if not s.groq_api_key:
        raise GroqUnavailable("GROQ_API_KEY is not set")
    body: dict = {"model": s.groq_model, "messages": messages, "temperature": temperature,
                  "max_completion_tokens": max_tokens}
    if tools:
        body["tools"] = tools
        body["tool_choice"] = tool_choice or "auto"
    t0 = time.perf_counter()
    try:
        r = httpx.post(f"{s.groq_base_url.rstrip('/')}/chat/completions", json=body, timeout=s.groq_timeout_s,
                       headers={"Authorization": f"Bearer {s.groq_api_key}"})
    except httpx.HTTPError as e:
        raise GroqUnavailable(f"network: {e}") from e
    if r.status_code >= 400:
        raise GroqUnavailable(f"HTTP {r.status_code}: {r.text[:300]}")
    data = r.json()
    ms = int((time.perf_counter() - t0) * 1000)
    usage = data.get("usage", {})
    USAGE["calls"] += 1
    USAGE["input_tokens"] += usage.get("prompt_tokens", 0)
    USAGE["output_tokens"] += usage.get("completion_tokens", 0)
    USAGE["total_latency_ms"] += ms
    log.info("groq model=%s latency_ms=%d in=%s out=%s", s.groq_model, ms,
             usage.get("prompt_tokens"), usage.get("completion_tokens"))
    return data


def tool_arguments(data: dict, name: str) -> dict:
    msg = data["choices"][0]["message"]
    for call in msg.get("tool_calls") or []:
        fn = call.get("function", {})
        if fn.get("name") == name:
            args = fn.get("arguments") or "{}"
            return json.loads(args) if isinstance(args, str) else args
    raise ValueError(f"model did not call {name}")


def text(data: dict) -> str:
    return (data["choices"][0]["message"].get("content") or "").strip()
