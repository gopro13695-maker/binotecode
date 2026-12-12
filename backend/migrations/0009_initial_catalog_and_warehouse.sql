-- Seed the initial Moscow catalog taxonomy and primary warehouse.
-- This adds structure only; it does not invent products, prices, or stock.

INSERT OR IGNORE INTO categories
  (id,parent_id,name,slug,description,image_key,sort_order,is_active,is_custom,created_by,created_at,updated_at)
VALUES
  ('cat_batteries',NULL,'Аккумуляторы','akkumulyatory','Аккумуляторы для ноутбуков',NULL,10,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_power',NULL,'Блоки питания','bloki-pitaniya','Блоки питания и адаптеры',NULL,20,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_cooling',NULL,'Вентиляторы и кулеры','ventilyatory-i-kulery','Системы охлаждения',NULL,30,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_screens',NULL,'Экраны и матрицы','ekrany-i-matricy','Дисплеи и матрицы ноутбуков',NULL,40,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_cables',NULL,'Шлейфы','shleyfy','Шлейфы и кабели ноутбуков',NULL,50,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_cases',NULL,'Корпусные детали','korpusnye-detali','Корпусные элементы и крышки',NULL,60,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_connectors',NULL,'Разъёмы питания','razemy-pitaniya','Разъёмы питания и DC jack',NULL,70,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_keyboards',NULL,'Клавиатуры','klaviatury','Клавиатуры для ноутбуков',NULL,80,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER)),
  ('cat_boards',NULL,'Материнские платы','materinskie-platy','Материнские платы ноутбуков',NULL,90,1,0,NULL,CAST(unixepoch('subsec')*1000 AS INTEGER),CAST(unixepoch('subsec')*1000 AS INTEGER));

INSERT OR IGNORE INTO warehouses (id,name,code,address,is_active,created_at)
VALUES ('warehouse_moscow_main','Основной склад — Москва','MOSCOW-MAIN','Москва',1,CAST(unixepoch('subsec')*1000 AS INTEGER));
