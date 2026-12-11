CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pg_trgm;    -- fuzzy name search

CREATE TABLE shops (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  timezone    TEXT NOT NULL DEFAULT 'Asia/Karachi',
  owner_whatsapp TEXT,                       -- e.g. 'whatsapp:+92300...' (fake/teammate) for the stretch flow
  is_demo     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- No login in the MVP. One seeded owner is the actor for audit events.
CREATE TABLE users (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id     UUID NOT NULL REFERENCES shops(id),
  name        TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'OWNER' CHECK (role IN ('OWNER','STAFF','SYSTEM')),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE customers (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id         UUID NOT NULL REFERENCES shops(id),
  name            TEXT NOT NULL,
  name_normalized TEXT NOT NULL,              -- lowercase, trimmed, honorifics removed (see 05 §Matching)
  phone           TEXT,                       -- fake numbers only
  aliases         TEXT[] NOT NULL DEFAULT '{}', -- e.g. {'ali bhai','ali sahab'}
  notes           TEXT,
  opening_balance INTEGER NOT NULL DEFAULT 0 CHECK (opening_balance >= 0),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo         BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_customers_shop_name  ON customers (shop_id, name_normalized);
CREATE INDEX ix_customers_shop_phone ON customers (shop_id, phone);
CREATE INDEX ix_customers_name_trgm  ON customers USING gin (name_normalized gin_trgm_ops);

CREATE TABLE pending_proposals (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id       UUID NOT NULL REFERENCES shops(id),
  source        TEXT NOT NULL CHECK (source IN ('TEXT','WEB_VOICE','WHATSAPP')),
  source_text   TEXT NOT NULL,                -- final (possibly edited) transcript
  audio_s3_key  TEXT,
  parsed_json   JSONB NOT NULL,               -- validated AI output + match results (see 05)
  status        TEXT NOT NULL DEFAULT 'PENDING'
                CHECK (status IN ('PENDING','APPROVED','PARTIALLY_APPROVED','REJECTED','EXPIRED')),
  created_by    UUID NOT NULL REFERENCES users(id),
  decided_by    UUID REFERENCES users(id),
  decided_at    TIMESTAMPTZ,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE transactions (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id          UUID NOT NULL REFERENCES shops(id),
  customer_id      UUID NOT NULL REFERENCES customers(id),
  type             TEXT NOT NULL CHECK (type IN ('CREDIT','PAYMENT','ADJUSTMENT')),
  direction        TEXT CHECK (direction IN ('INCREASE','DECREASE')),
  amount           INTEGER NOT NULL CHECK (amount > 0 AND amount <= 10000000),
  note             TEXT,
  reason           TEXT,                       -- required for ADJUSTMENT
  status           TEXT NOT NULL DEFAULT 'APPROVED' CHECK (status IN ('APPROVED','VOID')),
  occurred_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  proposal_id      UUID REFERENCES pending_proposals(id),
  proposal_item    INTEGER,                    -- index within parsed_json.transactions
  adjusts_txn_id   UUID REFERENCES transactions(id),
  created_by       UUID NOT NULL REFERENCES users(id),
  approved_by      UUID NOT NULL REFERENCES users(id),
  approved_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  idempotency_key  TEXT,
  CHECK ( (type = 'ADJUSTMENT' AND direction IS NOT NULL AND reason IS NOT NULL)
       OR (type <> 'ADJUSTMENT' AND direction IS NULL) )
);
CREATE INDEX ix_txn_shop_customer_time ON transactions (shop_id, customer_id, occurred_at);
CREATE UNIQUE INDEX ux_txn_idem ON transactions (shop_id, idempotency_key) WHERE idempotency_key IS NOT NULL;
CREATE UNIQUE INDEX ux_txn_proposal_item ON transactions (proposal_id, proposal_item) WHERE proposal_id IS NOT NULL;

CREATE TABLE transaction_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id         UUID NOT NULL REFERENCES shops(id),
  transaction_id  UUID REFERENCES transactions(id),
  proposal_id     UUID REFERENCES pending_proposals(id),
  customer_id     UUID REFERENCES customers(id),
  event_type      TEXT NOT NULL,   -- see list below
  old_value       JSONB,
  new_value       JSONB,
  reason          TEXT,
  actor_id        UUID NOT NULL REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX ix_events_shop_time ON transaction_events (shop_id, created_at DESC);

CREATE TABLE reminders (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id      UUID NOT NULL REFERENCES shops(id),
  customer_id  UUID NOT NULL REFERENCES customers(id),
  balance_at_draft INTEGER NOT NULL,
  draft_text   TEXT NOT NULL,
  final_text   TEXT,
  status       TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT','OPENED','SENT','DISCARDED')),
  created_by   UUID NOT NULL REFERENCES users(id),
  sent_by      UUID REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at      TIMESTAMPTZ
);
