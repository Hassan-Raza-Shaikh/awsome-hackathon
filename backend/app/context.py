"""Request context. No auth in the MVP: one demo shop and one owner from .env.
Keep this the only place that decides who is acting, so login can be added later."""
import uuid
from dataclasses import dataclass

from app.config import get_settings


@dataclass(frozen=True)
class Context:
    shop_id: uuid.UUID
    actor_id: uuid.UUID


def get_context() -> Context:
    s = get_settings()
    return Context(shop_id=uuid.UUID(s.shop_id), actor_id=uuid.UUID(s.owner_id))
