-- Product variants and SKU-level stock. Legacy product-level stock remains supported for products without variants.
CREATE TABLE IF NOT EXISTS product_variants (
  id TEXT PRIMARY KEY,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku TEXT NOT NULL UNIQUE,
  barcode TEXT UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  attributes_json TEXT NOT NULL DEFAULT '{}',
  price_kopecks INTEGER NOT NULL CHECK (price_kopecks >= 0),
  old_price_kopecks INTEGER CHECK (old_price_kopecks IS NULL OR old_price_kopecks >= 0),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','archived')),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_variants_product_status ON product_variants(product_id,status,sort_order);
CREATE TABLE IF NOT EXISTS variant_inventory (
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (warehouse_id,variant_id),
  CHECK (quantity_reserved <= quantity_on_hand)
);
CREATE INDEX IF NOT EXISTS idx_variant_inventory_variant ON variant_inventory(variant_id,warehouse_id);
CREATE TABLE IF NOT EXISTS variant_inventory_movements (
  id TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt','sale','return','write_off','adjustment','reservation_release')),
  quantity_delta INTEGER NOT NULL CHECK (quantity_delta <> 0),
  reference_type TEXT,
  reference_id TEXT,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  comment TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_variant_movements_variant ON variant_inventory_movements(variant_id,created_at);
CREATE TABLE IF NOT EXISTS variant_stock_reservations (
  id TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  variant_id TEXT NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  order_id TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL CHECK (status IN ('active','consumed','released','expired')),
  expires_at INTEGER,
  created_at INTEGER NOT NULL,
  released_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_variant_reservations_expiry ON variant_stock_reservations(status,expires_at);
