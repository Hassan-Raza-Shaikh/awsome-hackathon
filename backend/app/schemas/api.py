from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class CustomerCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    phone: str | None = None
    aliases: list[str] = []
    opening_balance: int = Field(default=0, ge=0, le=10_000_000)
    notes: str | None = None


class CustomerUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=80)
    phone: str | None = None
    aliases: list[str] | None = None
    notes: str | None = None
    is_active: bool | None = None


class TransactionCreate(BaseModel):
    customer_id: str
    type: Literal["CREDIT", "PAYMENT"]
    amount: int
    note: str | None = None
    occurred_at: datetime | None = None
    idempotency_key: str | None = None


class AdjustRequest(BaseModel):
    direction: Literal["INCREASE", "DECREASE"]
    amount: int
    reason: str = Field(min_length=1)
    idempotency_key: str | None = None


class InterpretRequest(BaseModel):
    text: str
    source: Literal["TEXT", "WEB_VOICE", "WHATSAPP"] = "TEXT"
    audio_s3_key: str | None = None


class ProposalItemEdit(BaseModel):
    model_config = {"extra": "forbid"}
    index: int
    customer_id: str | None = None
    amount: int | None = None
    type: Literal["CREDIT", "PAYMENT", "ADJUSTMENT"] | None = None
    direction: Literal["INCREASE", "DECREASE"] | None = None
    reason: str | None = None
    note: str | None = None
    dropped: bool | None = None


class ProposalEdit(BaseModel):
    items: list[ProposalItemEdit]


class ApproveRequest(BaseModel):
    item_indexes: list[int] | None = None
    idempotency_key: str | None = None


class RejectRequest(BaseModel):
    reason: str | None = None


class ReminderDraftRequest(BaseModel):
    tone: Literal["polite", "friendly", "formal"] = "polite"


class ReminderTextRequest(BaseModel):
    final_text: str | None = None
