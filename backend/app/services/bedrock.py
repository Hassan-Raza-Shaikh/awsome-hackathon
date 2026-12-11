"""Thin Amazon Bedrock Runtime (Converse API) client with call logging."""
import logging
import time

from app.config import get_settings

log = logging.getLogger("udhaaros.bedrock")
_client = None


class BedrockUnavailable(Exception):
    pass


def client():
    global _client
    if _client is None:
        s = get_settings()
        if not s.bedrock_model_id:
            raise BedrockUnavailable("BEDROCK_MODEL_ID is not set")
        try:
            import boto3
            from botocore.config import Config

            session = boto3.Session(profile_name=s.aws_profile or None, region_name=s.aws_region)
            _client = session.client(
                "bedrock-runtime",
                config=Config(read_timeout=s.bedrock_timeout_s, connect_timeout=5,
                              retries={"max_attempts": 2}),
            )
        except Exception as e:  # missing profile, no credentials, ...
            raise BedrockUnavailable(str(e)) from e
    return _client


# Running totals so the dashboard / judges can see real cost numbers.
USAGE = {"calls": 0, "input_tokens": 0, "output_tokens": 0, "total_latency_ms": 0}


def converse(**kwargs) -> dict:
    s = get_settings()
    t0 = time.perf_counter()
    try:
        resp = client().converse(modelId=s.bedrock_model_id, **kwargs)
    except BedrockUnavailable:
        raise
    except Exception as e:
        log.warning("bedrock call failed: %s", e)
        raise BedrockUnavailable(str(e)) from e
    ms = int((time.perf_counter() - t0) * 1000)
    usage = resp.get("usage", {})
    USAGE["calls"] += 1
    USAGE["input_tokens"] += usage.get("inputTokens", 0)
    USAGE["output_tokens"] += usage.get("outputTokens", 0)
    USAGE["total_latency_ms"] += ms
    log.info("bedrock model=%s latency_ms=%d in=%s out=%s", s.bedrock_model_id, ms,
             usage.get("inputTokens"), usage.get("outputTokens"))
    return resp
