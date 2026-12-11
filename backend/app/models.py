"""SQLAlchemy models mirroring app/schema.sql (the schema itself is created from that SQL)."""
import uuid
from datetime import datetime

from sqlalchemy import ARRAY, Boolean, DateTime, ForeignKey, Integer, Text, func
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


def _id() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


def _fk(target: str, nullable: bool = False) -> Mapped:
    return mapped_column(UUID(as_uuid=True), ForeignKey(target), nullable=nullable)


def _now() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now(), nullable=False)


class Shop(Base):
    __tablename__ = "shops"
    id: Mapped[uuid.UUID] = _id()
    name: Mapped[str] = mapped_column(Text)
    timezone: Mapped[str] = mapped_column(Text, default="Asia/Karachi")
    owner_whatsapp: Mapped[str | None] = mapped_column(Text)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _now()


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = _id()
    shop_id: Mapped[uuid.UUID] = _fk("shops.id")
    name: Mapped[str] = mapped_column(Text)
    role: Mapped[str] = mapped_column(Text, default="OWNER")
    created_at: Mapped[datetime] = _now()


class Customer(Base):
    __tablename__ = "customers"
    id: Mapped[uuid.UUID] = _id()
    shop_id: Mapped[uuid.UUID] = _fk("shops.id")
    name: Mapped[str] = mapped_column(Text)
    name_normalized: Mapped[str] = mapped_column(Text)
    phone: Mapped[str | None] = mapped_column(Text)
    aliases: Mapped[list[str]] = mapped_column(ARRAY(Text), default=list)
    notes: Mapped[str | None] = mapped_column(Text)
    opening_balance: Mapped[int] = mapped_column(Integer, default=0)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = _now()


class PendingProposal(Base):
    __tablename__ = "pending_proposals"
    id: Mapped[uuid.UUID] = _id()
    shop_id: Mapped[uuid.UUID] = _fk("shops.id")
    source: Mapped[str] = mapped_column(Text)
    source_text: Mapped[str] = mapped_column(Text)
    audio_s3_key: Mapped[str | None] = mapped_column(Text)
    parsed_json: Mapped[dict] = mapped_column(JSONB)
    status: Mapped[str] = mapped_column(Text, default="PENDING")
    created_by: Mapped[uuid.UUID] = _fk("users.id")
    decided_by: Mapped[uuid.UUID | None] = _fk("users.id", nullable=True)
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = _now()


class Transaction(Base):
    __tablename__ = "transactions"
    id: Mapped[uuid.UUID] = _id()
    shop_id: Mapped[uuid.UUID] = _fk("shops.id")
    customer_id: Mapped[uuid.UUID] = _fk("customers.id")
    type: Mapped[str] = mapped_column(Text)
    direction: Mapped[str | None] = mapped_column(Text)
    amount: Mapped[int] = mapped_column(Integer)
    note: Mapped[str | None] = mapped_column(Text)
    reason: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, default="APPROVED")
    occurred_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    proposal_id: Mapped[uuid.UUID | None] = _fk("pending_proposals.id", nullable=True)
    proposal_item: Mapped[int | None] = mapped_column(Integer)
    adjusts_txn_id: Mapped[uuid.UUID | None] = _fk("transactions.id", nullable=True)
    created_by: Mapped[uuid.UUID] = _fk("users.id")
    approved_by: Mapped[uuid.UUID] = _fk("users.id")
    approved_at: Mapped[datetime] = _now()
    idempotency_key: Mapped[str | None] = mapped_column(Text)


class TransactionEvent(Base):
    __tablename__ = "transaction_events"
    id: Mapped[uuid.UUID] = _id()
    shop_id: Mapped[uuid.UUID] = _fk("shops.id")
    transaction_id: Mapped[uuid.UUID | None] = _fk("transactions.id", nullable=True)
    proposal_id: Mapped[uuid.UUID | None] = _fk("pending_proposals.id", nullable=True)
    customer_id: Mapped[uuid.UUID | None] = _fk("customers.id", nullable=True)
    event_type: Mapped[str] = mapped_column(Text)
    old_value: Mapped[dict | None] = mapped_column(JSONB)
    new_value: Mapped[dict | None] = mapped_column(JSONB)
    reason: Mapped[str | None] = mapped_column(Text)
    actor_id: Mapped[uuid.UUID] = _fk("users.id")
    created_at: Mapped[datetime] = _now()


class Reminder(Base):
    __tablename__ = "reminders"
    id: Mapped[uuid.UUID] = _id()
    shop_id: Mapped[uuid.UUID] = _fk("shops.id")
    customer_id: Mapped[uuid.UUID] = _fk("customers.id")
    balance_at_draft: Mapped[int] = mapped_column(Integer)
    draft_text: Mapped[str] = mapped_column(Text)
    final_text: Mapped[str | None] = mapped_column(Text)
    status: Mapped[str] = mapped_column(Text, default="DRAFT")
    created_by: Mapped[uuid.UUID] = _fk("users.id")
    sent_by: Mapped[uuid.UUID | None] = _fk("users.id", nullable=True)
    created_at: Mapped[datetime] = _now()
    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
