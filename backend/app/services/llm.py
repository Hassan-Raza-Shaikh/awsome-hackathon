"""Provider layer: Amazon Bedrock first, Groq as a fallback when Bedrock fails
(not configured, access denied, throttled, timed out). AI_PRIMARY=groq flips the order.

Callers get back which provider answered, so the UI and audit log can show it."""
import logging

from app.config import get_settings
from app.services import bedrock, groq

log = logging.getLogger("udhaaros.llm")


class LLMUnavailable(Exception):
    def __init__(self, reasons: dict[str, str]):
        super().__init__("; ".join(f"{k}: {v}" for k, v in reasons.items()) or "no AI provider configured")
        self.reasons = reasons


def order() -> list[str]:
    s = get_settings()
    first = "groq" if s.ai_primary.lower() == "groq" else "bedrock"
    return [first, "bedrock" if first == "groq" else "groq"]


def available() -> list[str]:
    s = get_settings()
    out = []
    for p in order():
        if (p == "bedrock" and s.bedrock_model_id) or (p == "groq" and s.groq_api_key):
            out.append(p)
    return out


def _bedrock_tool(system: str, user: str, tool_name: str, description: str, schema: dict,
                  max_tokens: int) -> dict:
    resp = bedrock.converse(
        system=[{"text": system}],
        messages=[{"role": "user", "content": [{"text": user}]}],
        toolConfig={"tools": [{"toolSpec": {"name": tool_name, "description": description,
                                            "inputSchema": {"json": schema}}}],
                    "toolChoice": {"tool": {"name": tool_name}}},
        inferenceConfig={"temperature": 0, "maxTokens": max_tokens},
    )
    for block in resp["output"]["message"]["content"]:
        if "toolUse" in block:
            return block["toolUse"]["input"]
    raise ValueError(f"model did not call {tool_name}")


def _groq_tool(system: str, user: str, tool_name: str, description: str, schema: dict, max_tokens: int) -> dict:
    data = groq.chat(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        tools=[{"type": "function", "function": {"name": tool_name, "description": description,
                                                 "parameters": schema}}],
        tool_choice={"type": "function", "function": {"name": tool_name}},
        temperature=0, max_tokens=max_tokens,
    )
    return groq.tool_arguments(data, tool_name)


def tool_call(system: str, user: str, *, tool_name: str, description: str, schema: dict,
              max_tokens: int = 1000) -> tuple[dict, str]:
    """Force one structured tool call. Returns (tool input, provider). Raises LLMUnavailable."""
    reasons: dict[str, str] = {}
    for p in order():
        try:
            if p == "bedrock":
                return _bedrock_tool(system, user, tool_name, description, schema, max_tokens), "bedrock"
            return _groq_tool(system, user, tool_name, description, schema, max_tokens), "groq"
        except (bedrock.BedrockUnavailable, groq.GroqUnavailable) as e:
            reasons[p] = str(e)[:300]
            log.warning("%s unavailable, trying next provider: %s", p, e)
    raise LLMUnavailable(reasons)


def complete(system: str, user: str, *, temperature: float = 0.3, max_tokens: int = 300) -> tuple[str, str]:
    """Plain text completion. Returns (text, provider). Raises LLMUnavailable."""
    reasons: dict[str, str] = {}
    for p in order():
        try:
            if p == "bedrock":
                resp = bedrock.converse(system=[{"text": system}],
                                        messages=[{"role": "user", "content": [{"text": user}]}],
                                        inferenceConfig={"temperature": temperature, "maxTokens": max_tokens})
                parts = [b["text"] for b in resp["output"]["message"]["content"] if "text" in b]
                return " ".join(parts).strip(), "bedrock"
            data = groq.chat([{"role": "system", "content": system}, {"role": "user", "content": user}],
                             temperature=temperature, max_tokens=max_tokens)
            return groq.text(data), "groq"
        except (bedrock.BedrockUnavailable, groq.GroqUnavailable) as e:
            reasons[p] = str(e)[:300]
            log.warning("%s unavailable, trying next provider: %s", p, e)
    raise LLMUnavailable(reasons)
