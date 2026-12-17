import test from 'node:test';
import assert from 'node:assert/strict';
import {worker,env,sqlite} from './helpers/store-fixture.mjs';

const key=()=>({'Idempotency-Key':'fixture-order-'+crypto.randomUUID()});
const userPassword='synthesized test password 412';
async function req(path, method='GET', body, token, headers={}) {
  const hasBody=body!==undefined;
  const isJson=hasBody&&!Buffer.isBuffer(body);
  const response=await worker.fetch(new Request('https://example.test/api/v1'+path,{method,headers:{...(isJson?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...headers},...(hasBody?{body:isJson?JSON.stringify(body):body}:{})}),env);
  return {status:response.status,headers:response.headers,body:response.headers.get('content-type')?.includes('json')?await response.json():Buffer.from(await response.arrayBuffer())};
}
const assertStatus=(result, code)=>assert.equal(result.status,code,JSON.stringify(result.body));
const register=async (email,fullName='Тестовый Покупатель')=>{
  const result=await req('/auth/register','POST',{email,password:userPassword,fullName});
  assertStatus(result,201);
  return result.body;
};
const staff=await register('staff@fixture.test','Тестовый Сотрудник');
assertStatus(await req('/auth/bootstrap/super-admin','POST',{email:staff.user.email},null,{'X-Bootstrap-Secret':env.BOOTSTRAP_ADMIN_SECRET}),200);
const admin=staff.accessToken;
const warehouseId='warehouse_moscow_main';
const orderArgs={deliveryMethod:'pickup',phone:'+79001112233',comment:'Позвонить перед выдачей'};

test('registration, API login, current profile and logout', async()=>{
  const customer=await register('profile@fixture.test','Мария Тестовая');
  const login=await req('/auth/login','POST',{email:customer.user.email,password:userPassword});
  assertStatus(login,200);
  const token=login.body.accessToken;
  assert.equal((await req('/auth/me','GET',undefined,token)).body.user.fullName,'Мария Тестовая');
  assertStatus(await req('/auth/logout','POST',undefined,token),200);
  assertStatus(await req('/auth/me','GET',undefined,token),401);
});

test('public catalog with parent, child product search, variant detail, and media',async()=>{
  const categories=await req('/catalog/categories');
  assert.equal(categories.body.items.find(i=>i.id==='fixture_child').parent_id,'cat_batteries');
  const listed=await req('/products?category=cat_batteries&limit=1&page=2');
  assert.equal(listed.body.total,3);
  assert.equal(listed.body.items[0].id,'fixture_legacy');
  const search=await req('/search?q=FIXTURE-400-C');
  assert.equal(search.body.items[0]?.id,'fixture_child_product');
  const detail=await req('/products/test-acer-battery');
  assert.equal(detail.body.product.id,'fixture_battery');
  assert.equal(detail.body.variants.length,2);
  assert.equal(detail.body.availableQuantity,8);
  assert.match(detail.body.images[0].url,/\/media\/fixture_image$/);
  const image=await req('/media/fixture_image');
  assertStatus(image,200);
  assert.equal(image.headers.get('Content-Type'),'image/png');
});

test('cart/order lifecycle: add 2 SKUs; edit/remove line; quote; retry same order; cancel and release stock',async()=>{
  const {accessToken:token}=await register('checkout@fixture.test');
  assert.deepEqual((await req('/cart','GET',undefined,token)).body.items,[]);
  const variant=await req('/cart/items','POST',{productId:'fixture_battery',variantId:'fixture_variant_small',quantity:1},token);
  assertStatus(variant,200);
  const line=variant.body.items[0].cart_line_id;
  assert.equal((await req('/cart/items/'+line,'PATCH',{quantity:2},token)).body.items[0].quantity,2);
  const extra=await req('/cart/items','POST',{productId:'fixture_legacy',quantity:1},token);
  assert.equal(extra.body.items.length,2);
  assert.equal((await req('/cart/items/'+extra.body.items.find(i=>i.product_id==='fixture_legacy').cart_line_id,'DELETE',undefined,token)).body.items.length,1);
  const quote=await req('/checkout/quote','POST',{deliveryMethod:'pickup'},token);
  assertStatus(quote,200);
  assert.equal(quote.body.totalKopecks,1198000);
  const headers=key();
  const order=await req('/checkout/orders','POST',orderArgs,token,headers);
  assertStatus(order,201);
  assert.equal(order.body.totalKopecks,quote.body.totalKopecks);
  assert.deepEqual((await req('/checkout/orders','POST',orderArgs,token,headers)).body,order.body);
  const id=order.body.orderId;
  assert.equal((await req('/account/orders','GET',undefined,token)).body.items[0].id,id);
  const details=await req('/account/orders/'+id,'GET',undefined,token);
  assert.equal(details.body.items[0].sku_snapshot,'FIXTURE-101');
  assert.equal(details.body.history[0].new_status,'pending_payment');
  assert.equal(details.body.order.comment,orderArgs.comment);
  assert.equal((await req('/cart','GET',undefined,token)).body.items.length,0);
  const smallQty=async()=>(await req('/admin/inventory?productId=fixture_battery','GET',undefined,admin)).body.items.find(i=>i.variant_id==='fixture_variant_small').quantity_reserved;
  assert.equal(await smallQty(),2);
  assertStatus(await req('/orders/'+id+'/payment','POST',undefined,token),503);
  assertStatus(await req('/orders/'+id+'/cancel','POST',undefined,token),200);
  assert.equal((await req('/account/orders/'+id,'GET',undefined,token)).body.order.status,'cancelled');
  assert.equal(await smallQty(),0);
});

test('configured courier quote matches fees and respects free threshold',async()=>{
  const {accessToken:token}=await register('courier@fixture.test');
  assertStatus(await req('/admin/settings','PATCH',{settings:{'delivery.courier.enabled':true,'delivery.courier.price_kopecks':25000,'delivery.free_threshold_kopecks':500000}},admin),200);
  await req('/cart/items','POST',{productId:'fixture_legacy',quantity:1},token);
  const address={city:'Москва',street:'Тестовая',building:'1',recipient:'Тестовый Покупатель',phone:'+79001112233'};
  const paid=await req('/checkout/quote','POST',{deliveryMethod:'courier',address},token);
  assertStatus(paid,200);
  assert.equal(paid.body.deliveryKopecks,25000);
  await req('/cart/items','POST',{productId:'fixture_legacy',quantity:1},token);
  const free=await req('/checkout/quote','POST',{deliveryMethod:'courier',address},token);
  assertStatus(free,200);
  assert.equal(free.body.deliveryKopecks,0);
});

test('staff receives stock and can write off existing stock on hand',async()=>{
  const quantity=async()=>(await req('/admin/inventory?productId=fixture_legacy','GET',undefined,admin)).body.items[0].quantity_on_hand;
  const before=await quantity();
  const data={productId:'fixture_legacy',warehouseId};
  assertStatus(await req('/admin/inventory/movements','POST',{...data,type:'receipt',quantity:4},admin),201);
  assert.equal(await quantity(),before+4);
  assertStatus(await req('/admin/inventory/movements','POST',{...data,type:'write_off',quantity:2},admin),201);
  assert.equal(await quantity(),before+2);
});

test('quote and placement agree for a line across active warehouses',async()=>{
  const secondary='fixture_warehouse_secondary';
  sqlite.prepare('INSERT INTO warehouses (id,name,code,is_active,created_at) VALUES (?,?,?,1,?)').run(secondary,'Дополнительный тестовый склад','FIXTURE-SECOND',Date.now());
  sqlite.prepare('INSERT INTO variant_inventory (warehouse_id,variant_id,quantity_on_hand,updated_at) VALUES (?,?,?,?)').run(secondary,'fixture_variant_large',2,Date.now());
  const {accessToken:token}=await register('warehouses@fixture.test');
  assertStatus(await req('/cart/items','POST',{productId:'fixture_battery',variantId:'fixture_variant_large',quantity:3},token),200);
  const quote=await req('/checkout/quote','POST',{deliveryMethod:'pickup'},token);
  const order=await req('/checkout/orders','POST',orderArgs,token,key());
  assert.equal(quote.status===200,order.status===201,'quote and placement must agree: '+JSON.stringify({quote:quote.status,placement:order.status,placementCode:order.body?.error?.code}));
});

test('scheduled expiry releases a real SQLite reservation, closes order and creates notice',async()=>{
  const {accessToken:token}=await register('expiry@fixture.test');
  await req('/cart/items','POST',{productId:'fixture_battery',variantId:'fixture_variant_small',quantity:1},token);
  const order=await req('/checkout/orders','POST',orderArgs,token,key());
  assertStatus(order,201);
  sqlite.prepare('UPDATE variant_stock_reservations SET expires_at=? WHERE order_id=?').run(Date.now()-1000,order.body.orderId);
  let expire;
  worker.scheduled({scheduledTime:Date.now(),cron:'*/5 * * * *'},env,{waitUntil(value){expire=value;}});
  await expire;
  assert.equal((await req('/account/orders/'+order.body.orderId,'GET',undefined,token)).body.order.status,'cancelled');
  const notices=await req('/account/notifications','GET',undefined,token);
  assert.equal(notices.body.unreadCount,1);
  const notice=notices.body.items[0];
  assertStatus(await req('/account/notifications/'+notice.id+'/read','POST',undefined,token),200);
  assert.equal((await req('/account/notifications','GET',undefined,token)).body.unreadCount,0);
});

test('staff shipment lifecycle, customer return, approval, warehouse receipt and notifications',async()=>{
  const {user,accessToken:token}=await register('returns@fixture.test');
  const id='fixture_paid_order',itemId='fixture_paid_item',now=Date.now();
  sqlite.prepare("INSERT INTO orders (id,order_number,user_id,status,payment_status,delivery_status,subtotal_kopecks,delivery_kopecks,total_kopecks,customer_snapshot_json,delivery_snapshot_json,created_at,updated_at) VALUES (?,?,?,'confirmed','paid','pending',?,0,?,'{}','{}',?,?)").run(id,'FIXTURE-PAID-1',user.id,289000,289000,now,now);
  sqlite.prepare("INSERT INTO order_items (id,order_id,product_id,sku_snapshot,name_snapshot,price_kopecks,quantity,line_total_kopecks,product_snapshot_json) VALUES (?,?,?,?,?, ?,1,?,'{}')").run(itemId,id,'fixture_legacy','FIXTURE-200-L','Тестовый товар',289000,289000);
  for (const status of ['processing','shipped','delivered']){
    assertStatus(await req('/admin/orders/'+id+'/status','PATCH',{status,...(status==='shipped'?{provider:'Фиктивная доставка',trackingNumber:'LOCAL-TEST-1'}:{})},admin),200);
  }
  const shipment=sqlite.prepare('SELECT tracking_number,status,delivered_at FROM shipments WHERE order_id=?').get(id);
  assert.equal(shipment.tracking_number,'LOCAL-TEST-1');
  assert.equal(shipment.status,'delivered');
  assert.ok(shipment.delivered_at>0);
  const request=await req('/account/returns','POST',{orderId:id,reason:'Не подошел',items:[{orderItemId:itemId,quantity:1}]},token);
  assertStatus(request,201);
  const ret=request.body.id;
  assertStatus(await req('/admin/returns/'+ret+'/review','POST',{decision:'approved'},admin),200);
  const quantity=async()=>(await req('/admin/inventory?productId=fixture_legacy','GET',undefined,admin)).body.items[0].quantity_on_hand;
  const before=await quantity();
  assertStatus(await req('/admin/returns/'+ret+'/receive','POST',{},admin),200);
  assert.equal(await quantity(),before+1);
  assertStatus(await req('/admin/returns/'+ret+'/receive','POST',{},admin),409);
  assert.equal(await quantity(),before+1);
  assert.equal((await req('/account/returns','GET',undefined,token)).body.items[0].status,'received');
  const notices=(await req('/account/notifications','GET',undefined,token)).body.items;
  assert.ok(notices.some(item=>item.type==='return.received'));
  assert.ok(notices.some(item=>item.type==='order.delivered'));
});


test('cart clear is authenticated, idempotent and does not touch other buyers', async () => {
  const {accessToken:token}=await register('clear-cart@fixture.test');
  const {accessToken:other}=await register('clear-other@fixture.test');
  for (const bearer of [token,other]) assertStatus(await req('/cart/items','POST',{productId:'fixture_legacy'},bearer),200);
  assertStatus(await req('/cart','DELETE'),401);
  const clear=await req('/cart','DELETE',undefined,token);
  assertStatus(clear,200);
  assert.deepEqual(clear.body.items,[]);
  assert.equal(clear.body.subtotalKopecks,0);
  assert.deepEqual((await req('/cart','DELETE',undefined,token)).body,clear.body);
  assert.deepEqual((await req('/cart','GET',undefined,token)).body,clear.body);
  assert.equal((await req('/cart','GET',undefined,other)).body.items.length,1);
});

test('profile update persists and password change keeps current session, revokes others', async () => {
  const {accessToken:token,user}=await register('update-profile@fixture.test');
  const login=await req('/auth/login','POST',{email:user.email,password:userPassword});
  assertStatus(login,200);
  const otherSession=login.body.accessToken;
  assertStatus(await req('/auth/me','PATCH',{fullName:'Новое Имя',email:'wrong@example.test'},token),200);
  assert.deepEqual((await req('/auth/me','GET',undefined,token)).body.user,{...user,fullName:'Новое Имя'});
  const newPassword='new synthesized password 143';
  assertStatus(await req('/auth/password/change','POST',{currentPassword:'not current',newPassword},token),403);
  assertStatus(await req('/auth/password/change','POST',{currentPassword:userPassword,newPassword},token),200);
  assertStatus(await req('/auth/me','GET',undefined,token),200);
  assertStatus(await req('/auth/me','GET',undefined,otherSession),401);
  assertStatus(await req('/auth/login','POST',{email:user.email,password:userPassword}),401);
  assertStatus(await req('/auth/login','POST',{email:user.email,password:newPassword}),200);
});

test('simultaneous checkout with different attempt keys converts one cart only', async () => {
  const {accessToken:token}=await register('raced-order@fixture.test');
  assertStatus(await req('/cart/items','POST',{productId:'fixture_legacy'},token),200);
  const before=sqlite.prepare('SELECT quantity_reserved FROM inventory WHERE product_id=?').get('fixture_legacy').quantity_reserved;
  const result=await Promise.all([req('/checkout/orders','POST',orderArgs,token,key()),req('/checkout/orders','POST',orderArgs,token,key())]);
  assert.deepEqual(result.map(item=>item.status).sort(),[201,409]);
  assert.equal((await req('/account/orders','GET',undefined,token)).body.items.length,1);
  assert.equal(sqlite.prepare('SELECT quantity_reserved FROM inventory WHERE product_id=?').get('fixture_legacy').quantity_reserved,before+1);
});


test('staff order details are permission-protected and do not weaken ownership on customer routes', async () => {
  const {accessToken:token}=await register('order-visibility@fixture.test');
  const {accessToken:other}=await register('different-buyer@fixture.test');
  await req('/cart/items','POST',{productId:'fixture_legacy'},token);
  const order=await req('/checkout/orders','POST',orderArgs,token,key());
  assertStatus(order,201);
  const id=order.body.orderId;
  assertStatus(await req('/admin/orders/'+id),401);
  assertStatus(await req('/admin/orders/'+id,'GET',undefined,token),403);
  assertStatus(await req('/account/orders/'+id,'GET',undefined,other),404);
  const details=await req('/admin/orders/'+id,'GET',undefined,admin);
  assertStatus(details,200);
  assert.equal(details.body.order.order_number,order.body.orderNumber);
  assert.equal(details.body.order.comment,orderArgs.comment);
  assert.equal(details.body.items[0].sku_snapshot,'FIXTURE-200-L');
});
