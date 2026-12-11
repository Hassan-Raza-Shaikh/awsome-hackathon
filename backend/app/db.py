from collections.abc import Iterator
from pathlib import Path

from sqlalchemy import create_engine, text
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings

SCHEMA_SQL = Path(__file__).with_name("schema.sql")

engine = create_engine(get_settings().database_url, pool_pre_ping=True, future=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


def get_db() -> Iterator[Session]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def create_schema(bind) -> None:
    """Run the canonical schema from docs/03-database.md (used by Alembic and tests)."""
    with bind.begin() as conn:
        conn.exec_driver_sql(SCHEMA_SQL.read_text())


def drop_schema(bind) -> None:
    with bind.begin() as conn:
        conn.execute(text("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"))
