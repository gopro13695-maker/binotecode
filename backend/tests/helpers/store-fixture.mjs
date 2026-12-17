import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { once } from 'node:events';
import worker from '../../src/index.ts';
import { Readable } from 'node:stream';

const migrations = new URL('../../migrations/', import.meta.url);
const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints:true });
for (const file of readdirSync(migrations).filter(f=>f.endsWith('.sql')).sort()) sqlite.exec(readFileSync(new URL(file, migrations),'utf8'));

const now=Date.now();
sqlite.exec(`
INSERT INTO categories (id,parent_id,name,slug,sort_order,created_at,updated_at) VALUES
 ('fixture_child','cat_batteries','Профессиональные аккумуляторы','test-subcategory',85,${now},${now}),
 ('fixture_root_1',NULL,'Дополнительные аксессуары для рабочих станций','test-accessories',95,${now},${now}),
 ('fixture_root_2',NULL,'Переходники для подключения внешних устройств','test-adapters',100,${now},${now});
INSERT INTO brands (id,name,slug,created_at,updated_at) VALUES ('fixture_acer','Acer','acer',${now},${now}),('fixture_lenovo','Lenovo','lenovo',${now},${now});
INSERT INTO products(id,sku,name,slug,description,brand_id,category_id,price_kopecks,status,created_at,updated_at) VALUES
 ('fixture_battery','FIXTURE-100-B','Аккумулятор Acer тестовый','test-acer-battery','Новый аккумулятор для ноутбука','fixture_acer','cat_batteries',549000,'active',${now},${now}),
 ('fixture_legacy','FIXTURE-200-L','Аккумулятор Acer запасной','test-acer-legacy','Второй аккумулятор','fixture_acer','cat_batteries',289000,'active',${now-1},${now}),
 ('fixture_keyboard','FIXTURE-300-K','Клавиатура Lenovo для IdeaPad со встроенной светодиодной подсветкой','test-lenovo-keyboard','','fixture_lenovo','cat_keyboards',199000,'active',${now-2},${now}),
 ('fixture_child_product','FIXTURE-400-C','Профессиональный Lenovo запасной аккумулятор','test-professional-battery','','fixture_lenovo','fixture_child',799000,'active',${now-3},${now});
INSERT INTO product_variants(id,product_id,sku,name,price_kopecks,sort_order,created_at,updated_at) VALUES
 ('fixture_variant_small','fixture_battery','FIXTURE-101','4000 mAh (тестовый вариант)',599000,0,${now},${now}),
 ('fixture_variant_large','fixture_battery','FIXTURE-102','5200 mAh (тестовый вариант)',759000,1,${now},${now});
INSERT INTO variant_inventory(warehouse_id,variant_id,quantity_on_hand,updated_at) VALUES
 ('warehouse_moscow_main','fixture_variant_small',6,${now}),
 ('warehouse_moscow_main','fixture_variant_large',2,${now});
INSERT INTO inventory (warehouse_id,product_id,quantity_on_hand,updated_at) VALUES
 ('warehouse_moscow_main','fixture_legacy',12,${now}),
 ('warehouse_moscow_main','fixture_child_product',7,${now});
INSERT INTO product_attributes (id,product_id,name,value,unit) VALUES
 ('fixture_capacity','fixture_battery','Ёмкость аккумулятора','4000','mAh'),
 ('fixture_voltage','fixture_battery','Выходное напряжение','15.4','V');
INSERT INTO product_images (id,product_id,object_key,alt,is_primary,created_at) VALUES
 ('fixture_image','fixture_battery','fixture-png','Тестовое изображение аккумулятора',1,${now});
`);

const DB = {
  prepare(sql) {
    return {
      sql,
      params:[],
      bind(...params){return {...this,params}},
      async first(column){
        const row=sqlite.prepare(this.sql).get(...this.params);
        return (column ? row?.[column] : row) ?? null;
      },
      async all(){
        return {success:true,results:sqlite.prepare(this.sql).all(...this.params)};
      },
      async run(){return this.runSync();},
      runSync(){
        const stmt=sqlite.prepare(this.sql);
        if(stmt.columns().length){
          const rows=stmt.all(...this.params);
          return {success:true,results:rows,meta:{changes:sqlite.prepare('SELECT changes() n').get().n}};
        }
        const {changes,lastInsertRowid}=stmt.run(...this.params);
        return {success:true,meta:{changes,last_row_id:lastInsertRowid}};
      },
    };
  },
  async batch(statements){
    sqlite.exec('BEGIN');
    try {
      const results=statements.map(stmt=>stmt.runSync());
      sqlite.exec('COMMIT');
      return results;
    } catch (error) {
      sqlite.exec('ROLLBACK');
      throw error;
    }
  },
};
const files = new Map([['fixture-png',{value:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAACiAAEivKDDAAAAAElFTkSuQmCC','base64'),httpMetadata:{contentType:'image/png'}}]]);
const env={
  DB,
  PRODUCT_MEDIA:{
    async put(key,value,conf){
      files.set(key,{value:Buffer.from(await new Response(value).arrayBuffer()),httpMetadata:conf?.httpMetadata});
    },
    async get(key){
      const file=files.get(key);
      return file?{body:new Response(file.value).body,httpEtag:'"fixture"',httpMetadata:file.httpMetadata}:null;
    },
    async delete(key){files.delete(key);}
  },
  BOOTSTRAP_ADMIN_SECRET: 'local-fixture-not-a-production-secret',
  CORS_ORIGINS: 'http://127.0.0.1:39100',
};
export const fixtureHostedCheckout = Object.freeze({
  PAYMENT_PROVIDER: 'yookassa',
  YOOKASSA_SHOP_ID: 'synthetic-shop',
  YOOKASSA_SECRET_KEY: 'invalid-local-fixture-only',
  PUBLIC_APP_URL: 'https://return.example.invalid',
});
export {sqlite,worker,env};
// A localhost-only HTTP adapter; this test fixture has no deploy path or merchant credentials.
export async function startFixtureServer(port = 0) {
  const server = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const data = Buffer.concat(chunks);
      const result = await worker.fetch(new Request('http://127.0.0.1:' + server.address().port + req.url, { method: req.method, headers: req.headers, ...(data.length ? { body: data } : {}) }), env);
      res.writeHead(result.status, Object.fromEntries(result.headers));
      if (result.body) Readable.fromWeb(result.body).pipe(res); else res.end();
    } catch (error) {
      res.writeHead(500).end(String(error));
    }
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  return server;
}
