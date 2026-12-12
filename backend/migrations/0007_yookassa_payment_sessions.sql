-- YooKassa hosted checkout metadata and provider refund ledger.
ALTER TABLE payments ADD COLUMN confirmation_url TEXT;
ALTER TABLE payments ADD COLUMN provider_status TEXT;
ALTER TABLE payments ADD COLUMN failure_reason TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_one_open_per_order
  ON payments(order_id,provider) WHERE status IN ('created','pending');

CREATE TABLE IF NOT EXISTS payment_refunds (
  id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL REFERENCES payments(id) ON DELETE RESTRICT,
  provider TEXT NOT NULL,
  provider_refund_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('created','pending','succeeded','failed','cancelled')),
  amount_kopecks INTEGER NOT NULL CHECK (amount_kopecks > 0),
  currency TEXT NOT NULL DEFAULT 'RUB',
  reason TEXT NOT NULL DEFAULT '',
  idempotency_key TEXT NOT NULL UNIQUE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payment_refunds_provider_id
  ON payment_refunds(provider,provider_refund_id) WHERE provider_refund_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment ON payment_refunds(payment_id,created_at);
