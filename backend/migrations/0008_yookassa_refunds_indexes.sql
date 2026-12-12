-- YooKassa refund workflow indexes. The existing orders.refund permission is intentionally
-- not granted to the baseline admin role; a super-admin can delegate it through RBAC.
CREATE INDEX IF NOT EXISTS idx_payment_refunds_active_amount
  ON payment_refunds(payment_id,status,amount_kopecks);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_provider_status
  ON payment_refunds(provider,provider_refund_id,status);
