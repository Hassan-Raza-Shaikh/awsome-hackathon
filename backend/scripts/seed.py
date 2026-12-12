"""Seed the fictional demo shop (docs/demo-data.md). ALL DATA IS MADE UP.

    python -m scripts.seed --reset
"""
import argparse
import random
import uuid
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import text

from app.config import get_settings
from app.context import Context
from app.db import SessionLocal, engine
from app.models import Customer, PendingProposal, Shop, TransactionEvent, User
from app.services import ledger_service
from app.services.matcher import normalize

CUSTOMERS = [  # name, phone, aliases, opening
    ("Ali Raza", "0300-0000101", ["ali bhai", "علی رضا", "علی بھائی"], 1500),
    ("Ali Khan", "0300-0000102", ["علی خان"], 0),
    ("Ahmed Siddiqui", "0300-0000103", ["ahmed", "احمد صدیقی", "احمد"], 1500),
    ("Bilal Hussain", "0300-0000104", ["bilal", "بلال حسین", "بلال"], 6000),
    ("Sana Tariq", "0300-0000105", ["sana", "sana baji", "ثنا طارق", "ثنا باجی"], 0),
    ("Imran Shah", "0300-0000106", ["imran", "عمران شاہ", "عمران"], 2200),
    ("Muhammad Usman", "0300-0000107", ["usman", "محمد عثمان", "عثمان"], 0),
    ("Fatima Noor", "0300-0000108", ["fatima", "فاطمہ نور", "فاطمہ"], 750),
    ("Kashif Mehmood", "0300-0000109", ["kashif", "کاشف محمود", "کاشف"], 3400),
    ("Nadia Akram", "0300-0000110", ["nadia", "نادیہ اکرم", "نادیہ"], 0),
    ("Hamza Iqbal", "0300-0000111", ["hamza", "حمزہ اقبال", "حمزہ"], 1100),
    ("Rubina Bibi", "0300-0000112", ["rubina", "روبینہ بی بی", "روبینہ"], 450),
]
CREDIT_BASKET = [150, 230, 380, 450, 600, 850, 1200, 1750, 2400]
PAYMENTS = [200, 500, 1000, 1500, 2000]
CREDIT_NOTES = ["saman", "ration", "doodh, anday", "cheeni, chai", "atta 10kg", "ghee, daal", "sabun, surf"]
TABLES = ["reminders", "transaction_events", "transactions", "pending_proposals", "customers", "users", "shops"]


def at(days_ago: int, rng: random.Random, tz: ZoneInfo, now: datetime) -> datetime:
    day = (now.astimezone(tz) - timedelta(days=days_ago)).date()
    t = datetime.combine(day, time(rng.randint(9, 21), rng.randint(0, 59)), tz)
    return min(t, now - timedelta(minutes=rng.randint(20, 90))).astimezone(timezone.utc)


def seed(reset: bool) -> None:
    s = get_settings()
    shop_id, owner_id = uuid.UUID(s.shop_id), uuid.UUID(s.owner_id)
    tz = ZoneInfo(s.app_timezone)
    rng = random.Random(42)
    now = datetime.now(timezone.utc)

    with SessionLocal() as db:
        if reset:
            db.execute(text("TRUNCATE " + ", ".join(TABLES) + " CASCADE"))
            db.commit()
        elif db.get(Shop, shop_id):
            print("Already seeded. Use --reset to start over.")
            return

        db.add(Shop(id=shop_id, name="Rehman General Store (DEMO)", timezone=s.app_timezone,
                    owner_whatsapp=s.owner_whatsapp or None, is_demo=True))
        db.flush()
        db.add(User(id=owner_id, shop_id=shop_id, name="Rehman (owner)", role="OWNER"))
        db.flush()
        ctx = Context(shop_id=shop_id, actor_id=owner_id)

        custs: dict[str, Customer] = {}
        for name, phone, aliases, opening in CUSTOMERS:
            c = Customer(id=uuid.uuid4(), shop_id=shop_id, name=name, name_normalized=normalize(name),
                         phone=phone, aliases=aliases, notes="DEMO DATA", opening_balance=opening,
                         is_active=True, is_demo=True)
            db.add(c)
            custs[name] = c
            # backdate creation so the ledger looks lived-in
            c.created_at = now - timedelta(days=60)
        db.flush()

        plan: list[tuple[datetime, str, str, int | None, str | None]] = []
        # Fixed stories
        plan += [(at(38, rng, tz, now), "Bilal Hussain", "PAYMENT", 1000, "cash"),
                 (at(24, rng, tz, now), "Bilal Hussain", "CREDIT", 1200, "atta 10kg"),
                 (at(9, rng, tz, now), "Bilal Hussain", "CREDIT", 600, "ghee, daal"),
                 (at(20, rng, tz, now), "Ali Khan", "CREDIT", 850, "ration"),
                 (at(12, rng, tz, now), "Ali Khan", "CREDIT", 450, "doodh, anday"),
                 (at(5, rng, tz, now), "Ali Khan", "PAYMENT", 500, "cash")]
        random_people = [n for n, *_ in CUSTOMERS if n not in ("Bilal Hussain", "Ali Khan")]
        for _ in range(53):
            plan.append((at(rng.randint(0, 29), rng, tz, now), rng.choice(random_people), "AUTO", None, None))
        plan.sort(key=lambda p: p[0])

        bal = {n: c.opening_balance for n, c in custs.items()}
        posted = []
        for when, name, kind, amount, note in plan:
            if kind == "AUTO":
                pay = bal[name] > 0 and rng.random() < 0.4
                if pay:
                    options = [p for p in PAYMENTS if p <= bal[name]] + [bal[name]]
                    amount, kind, note = rng.choice(options), "PAYMENT", "cash"
                else:
                    amount, kind, note = rng.choice(CREDIT_BASKET), "CREDIT", rng.choice(CREDIT_NOTES)
            bal[name] += amount if kind == "CREDIT" else -amount
            assert bal[name] >= 0
            posted.append((when, name, kind, amount, note))

        voice_idx = set(rng.sample(range(len(posted)), 6))
        for i, (when, name, kind, amount, note) in enumerate(posted):
            pid = None
            if i in voice_idx:
                said = (f"{name.split()[0]} ne {amount} diye" if kind == "PAYMENT"
                        else f"{name.split()[0]} ne {amount} ka {note} udhaar liya")
                p = PendingProposal(id=uuid.uuid4(), shop_id=shop_id, source="WEB_VOICE", source_text=said,
                                    parsed_json={"items": [], "unparsed": [], "seeded": True}, status="APPROVED",
                                    created_by=owner_id, decided_by=owner_id, decided_at=when)
                p.created_at = when
                db.add(p)
                db.flush()
                pid = p.id
            txn = ledger_service.post(db, ctx, customer_id=custs[name].id, type_=kind, amount=amount,
                                      note=note, occurred_at=when, proposal_id=pid,
                                      proposal_item=0 if pid else None)
            txn.approved_at = when

        # Existing documented correction for Kashif
        k_txn = ledger_service.post(db, ctx, customer_id=custs["Kashif Mehmood"].id, type_="CREDIT", amount=500,
                                    note="sabun, surf", occurred_at=at(16, rng, tz, now))
        k_txn.approved_at = k_txn.occurred_at
        adj = ledger_service.post(db, ctx, customer_id=custs["Kashif Mehmood"].id, type_="ADJUSTMENT",
                                  direction="DECREASE", amount=500, reason="double entry, DEMO",
                                  adjusts_txn_id=k_txn.id, note="Correction of CREDIT Rs 500",
                                  occurred_at=at(15, rng, tz, now), event_type="TXN_ADJUSTED")
        adj.approved_at = adj.occurred_at
        db.flush()
        # Make audit times match the backdated entries.
        db.execute(text("""UPDATE transaction_events e SET created_at = t.approved_at
                           FROM transactions t WHERE e.transaction_id = t.id"""))
        db.commit()

        print("DEMO DATA seeded: Rehman General Store (DEMO)")
        print(f"DEMO_SHOP_ID={shop_id}\nDEMO_OWNER_ID={owner_id}\n")
        rows = ledger_service.customer_rows(db, shop_id)
        print(f"{'Customer':<18}{'Phone':<15}{'Balance':>10}  Last payment")
        for r in rows:
            lp = r["last_payment_at"].astimezone(tz).strftime("%d %b") if r["last_payment_at"] else "-"
            print(f"{r['name']:<18}{r['phone']:<15}{r['balance']:>10,}  {lp}")
        total = sum(r["balance"] for r in rows)
        n = db.scalar(text("SELECT count(*) FROM transactions"))
        print(f"{'TOTAL OUTSTANDING':<33}{total:>10,}   ({n} transactions)")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--reset", action="store_true", help="wipe all data first")
    seed(ap.parse_args().reset)
    engine.dispose()
