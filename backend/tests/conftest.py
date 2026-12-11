import os
import uuid

import pytest

# Use a separate database for tests. Override with TEST_DATABASE_URL.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL", "postgresql+psycopg://udhaar:udhaar@localhost:5432/udhaaros_test")
os.environ["WHISPER_PRELOAD"] = "false"
os.environ.setdefault("DEMO_SHOP_ID", "00000000-0000-4000-8000-000000000001")
os.environ.setdefault("DEMO_OWNER_ID", "00000000-0000-4000-8000-000000000002")

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.db import SessionLocal, create_schema, drop_schema, engine  # noqa: E402
from app.main import app  # noqa: E402
from scripts.seed import seed  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    drop_schema(engine)
    create_schema(engine)
    yield


@pytest.fixture(autouse=True)
def _review_mode(monkeypatch):
    """Most tests exercise the review path; hands-free tests opt in with the `hands_free` fixture."""
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "auto_post", False)


@pytest.fixture()
def hands_free(monkeypatch):
    from app.config import get_settings
    monkeypatch.setattr(get_settings(), "auto_post", True)


@pytest.fixture()
def db_seeded():
    seed(reset=True)
    yield


@pytest.fixture()
def client(db_seeded):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def ids(client):
    return {c["name"]: c["id"] for c in client.get("/api/customers").json()}


@pytest.fixture()
def other_shop_customer(db_seeded):
    """A customer belonging to a different shop (for cross-shop 404 tests)."""
    shop, user, cust = uuid.uuid4(), uuid.uuid4(), uuid.uuid4()
    with SessionLocal() as db:
        db.execute(text("INSERT INTO shops (id, name) VALUES (:s, 'Other shop (DEMO)')"), {"s": shop})
        db.execute(text("INSERT INTO users (id, shop_id, name) VALUES (:u, :s, 'Other owner')"), {"u": user, "s": shop})
        db.execute(text("""INSERT INTO customers (id, shop_id, name, name_normalized)
                           VALUES (:c, :s, 'Stranger', 'stranger')"""), {"c": cust, "s": shop})
        db.commit()
    return str(cust)


class FakeModel:
    """Stands in for Bedrock: returns canned tool input for a given message."""

    def __init__(self, outputs):
        self.outputs = list(outputs)
        self.calls = []

    def __call__(self, messages):
        self.calls.append(messages)
        out = self.outputs.pop(0) if len(self.outputs) > 1 else self.outputs[0]
        if isinstance(out, Exception):
            raise out
        return out


@pytest.fixture()
def fake_model(monkeypatch):
    def install(*outputs):
        fm = FakeModel(outputs)
        monkeypatch.setattr("app.services.ai_extractor._call_model", fm)
        return fm
    return install


def item(mention, type_, amount, evidence, *, needs=False, reason=None, correction=None, direction=None, note=None):
    return {"customer_mention": mention, "type": type_, "direction": direction, "amount": amount,
            "self_correction": correction, "note": note, "needs_clarification": needs,
            "clarification_reason": reason, "evidence": evidence}
