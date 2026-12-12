-- Give legacy active reservations a bounded lifetime so the scheduled expiry job can release them.
UPDATE stock_reservations
SET expires_at = created_at + 1800000
WHERE status = 'active' AND expires_at IS NULL;

UPDATE variant_stock_reservations
SET expires_at = created_at + 1800000
WHERE status = 'active' AND expires_at IS NULL;
