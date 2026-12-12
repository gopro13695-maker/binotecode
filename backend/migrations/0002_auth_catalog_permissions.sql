-- Binote backend foundation: permissions, baseline roles and query indexes.
-- Safe to apply repeatedly. Timestamps are Unix milliseconds.

INSERT OR IGNORE INTO roles (id, code, name, is_system, created_at)
VALUES
  ('role_customer', 'customer', 'Покупатель', 1, CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  ('role_super_admin', 'super_admin', 'Суперадминистратор', 1, CAST(unixepoch('subsec') * 1000 AS INTEGER)),
  ('role_admin', 'admin', 'Администратор', 1, CAST(unixepoch('subsec') * 1000 AS INTEGER));

INSERT OR IGNORE INTO permissions (id, code, description) VALUES
  ('perm_dashboard_view','dashboard.view','Просмотр панели управления'),
  ('perm_products_view','products.view','Просмотр товаров'),
  ('perm_products_create','products.create','Создание товаров'),
  ('perm_products_update','products.update','Изменение товаров'),
  ('perm_products_archive','products.archive','Архивация товаров'),
  ('perm_categories_view','categories.view','Просмотр категорий'),
  ('perm_categories_create','categories.create','Создание категорий'),
  ('perm_categories_update','categories.update','Изменение категорий'),
  ('perm_categories_delete','categories.delete','Удаление категорий'),
  ('perm_categories_permissions_manage','categories.permissions.manage','Настройка прав категорий'),
  ('perm_brands_manage','brands.manage','Управление брендами'),
  ('perm_inventory_view','inventory.view','Просмотр остатков'),
  ('perm_inventory_receive','inventory.receive','Приёмка товара'),
  ('perm_inventory_adjust','inventory.adjust','Корректировка остатков'),
  ('perm_inventory_write_off','inventory.write_off','Списание товара'),
  ('perm_orders_view','orders.view','Просмотр заказов'),
  ('perm_orders_update_status','orders.update_status','Изменение статусов заказов'),
  ('perm_orders_cancel','orders.cancel','Отмена заказов'),
  ('perm_orders_refund','orders.refund','Возвраты денег'),
  ('perm_customers_view','customers.view','Просмотр покупателей'),
  ('perm_customers_update','customers.update','Изменение покупателей'),
  ('perm_staff_view','staff.view','Просмотр сотрудников'),
  ('perm_staff_manage','staff.manage','Управление сотрудниками и назначениями ролей'),
  ('perm_roles_view','roles.view','Просмотр ролей'),
  ('perm_roles_manage','roles.manage','Управление ролями'),
  ('perm_permissions_manage','permissions.manage','Управление разрешениями'),
  ('perm_content_view','content.view','Просмотр контента'),
  ('perm_content_manage','content.manage','Управление контентом'),
  ('perm_settings_view','settings.view','Просмотр настроек'),
  ('perm_settings_manage','settings.manage','Изменение настроек'),
  ('perm_analytics_view','analytics.view','Просмотр аналитики'),
  ('perm_audit_logs_view','audit_logs.view','Просмотр журнала действий'),
  ('perm_cost_view','inventory.cost.view','Просмотр закупочной стоимости'),
  ('perm_prices_update','products.prices.update','Изменение розничных цен');

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_super_admin', id FROM permissions;

INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT 'role_admin', id FROM permissions
WHERE code IN (
  'dashboard.view','products.view','products.create','products.update','products.archive',
  'categories.view','categories.create','categories.update','categories.delete',
  'brands.manage','inventory.view','inventory.receive','inventory.adjust','inventory.write_off',
  'orders.view','orders.update_status','orders.cancel','customers.view','customers.update',
  'staff.view','roles.view','content.view','content.manage','analytics.view','audit_logs.view'
);

CREATE INDEX IF NOT EXISTS idx_products_price_status ON products(status, price_kopecks);
CREATE INDEX IF NOT EXISTS idx_products_slug_status ON products(slug, status);
CREATE INDEX IF NOT EXISTS idx_brands_active_name ON brands(is_active, name);
CREATE INDEX IF NOT EXISTS idx_inventory_product ON inventory(product_id, warehouse_id);
CREATE INDEX IF NOT EXISTS idx_sessions_active ON sessions(user_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_users_email_normalized ON users(email_normalized);
CREATE INDEX IF NOT EXISTS idx_category_permissions_role ON category_permissions(role_id, category_id);
