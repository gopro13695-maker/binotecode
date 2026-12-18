import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromium} from 'playwright';
import {build,preview} from 'vite';
import {env,sqlite,startFixtureServer,fixtureHostedCheckout} from '../backend/tests/helpers/store-fixture.mjs';

// Real local Worker + SQLite + UI. No merchant credentials, payment actions or remote transport.
const dir=await mkdtemp(join(tmpdir(),'binote-stock-'));
const apiServer=await startFixtureServer();
const apiOrigin='http://127.0.0.1:'+apiServer.address().port, api=apiOrigin+'/api/v1';
const paymentPath=/\/orders\/[^/]+\/payment$/;
const denied=[], errors=[];
const originalFetch=globalThis.fetch;
globalThis.fetch=(input,init)=>{
  const u=new URL(input instanceof Request?input.url:input);
  if(u.origin!==apiOrigin||paymentPath.test(u.pathname)){denied.push(u.href);throw new Error('Non-fixture transport blocked');}
  return originalFetch(input,init);
};
let storefront,browser;
try {
  process.env.VITE_API_BASE_URL=api;
  Object.assign(env,fixtureHostedCheckout);
  execFileSync('npm',['run','prebuild'],{stdio:'inherit'});
  await build({build:{outDir:dir,emptyOutDir:true},logLevel:'warn'});
  storefront=await preview({build:{outDir:dir},preview:{host:'127.0.0.1',port:0},logLevel:'warn'});
  const origin='http://127.0.0.1:'+storefront.httpServer.address().port;
  env.CORS_ORIGINS=origin;
  browser=await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE}:{}),
    args:['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],
  });
  const now=Date.now();
  sqlite.prepare('INSERT INTO warehouses (id,name,code,is_active,created_at) VALUES (?,?,?,1,?)').run('stock_second','Второй склад','STOCK-SECOND',now);
  for(const [table,column,id] of [['inventory','product_id','fixture_legacy'],['variant_inventory','variant_id','fixture_variant_small']]) {
    sqlite.prepare(`UPDATE ${table} SET quantity_on_hand=2 WHERE ${column}=?`).run(id);
    sqlite.prepare(`INSERT INTO ${table}(warehouse_id,${column},quantity_on_hand,updated_at) VALUES ('stock_second',?,2,?)`).run(id,now);
  }
  const getContext=async(label,viewport)=>{
    const user=await fetch(api+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({email:label+'@example.test',password:'Fixture stock limit 2026',fullName:'Тестовый Покупатель'})});
    assert.equal(user.status,201);
    const {accessToken}=await user.json();
    const context=await browser.newContext({viewport});
    await context.route('**/*',route=>{
      const u=new URL(route.request().url());
      if(![origin,apiOrigin].includes(u.origin)||paymentPath.test(u.pathname)){denied.push(u.href);return route.abort();}
      return route.continue();
    });
    await context.addInitScript(({token,origin})=>{
      if(location.origin!==origin)return;
      sessionStorage.setItem('binote-access-token',token);localStorage.setItem('binote-cookie-choice','necessary');
    },{token:accessToken,origin});
    context.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
    return context;
  };
  const purchase=page=>page.getByRole('button',{name:'Добавить в корзину',exact:true});
  const count=async(page,n)=>page.getByRole('button',{name:'Открыть корзину · '+n+' шт.',exact:true}).waitFor();
  const add=async(page,status)=>{
    const [response]=await Promise.all([page.waitForResponse(r=>new URL(r.url()).pathname==='/api/v1/cart/items'&&r.request().method()==='POST'),purchase(page).click()]);
    assert.equal(response.status(),status);
    return response.json();
  };

  const mobile=await getContext('stock-sku',{width:390,height:844}),sku=await mobile.newPage();
  await sku.goto(origin+'/search?q=FIXTURE-101');
  await sku.locator('.search-hit .listing-stock').getByText('В наличии: 2 шт.',{exact:true}).waitFor();
  await sku.locator('.search-hit .listing-main').click();
  await sku.locator('.product-stock-status').getByText('В наличии: 2 шт.',{exact:true}).waitFor();
  assert.equal(await sku.locator('.product-variant-select select').inputValue(),'fixture_variant_small');
  await add(sku,200);await count(sku,1);await add(sku,200);await count(sku,2);
  assert.equal(await purchase(sku).isDisabled(),true);
  // The other variant remains a different line and may still be selected.
  await sku.locator('.product-variant-select select').selectOption('fixture_variant_large');
  assert.equal(await purchase(sku).isDisabled(),false);
  await sku.locator('.store-cart-button').click();
  await sku.locator('.cart-quantity output').getByText('2',{exact:true}).waitFor();
  assert.equal(await sku.getByRole('button',{name:'Увеличить количество: FIXTURE-101'}).isDisabled(),true);
  assert.equal(await sku.getByRole('button',{name:'Оформить заказ'}).isDisabled(),false);
  assert.equal(await sku.locator('.cart-stock-warning').count(),0);
  await mobile.close();

  const desktop=await getContext('stock-model',{width:1440,height:900});
  const first=await desktop.newPage(),second=await desktop.newPage();
  for(const page of [first,second]){
    await page.goto(origin+'/product/test-acer-legacy');
    await page.locator('.product-stock-status').getByText('В наличии: 2 шт.',{exact:true}).waitFor();
    await page.waitForFunction(()=>!!document.querySelector('.detail-actions button.purchase-button:not(:disabled)'));
  }
  await add(second,200);await count(second,1);await add(second,200);await count(second,2);
  assert.equal((await add(first,409)).error.code,'CART_QUANTITY_UNAVAILABLE');
  await count(first,2);assert.equal(await purchase(first).isDisabled(),true);
  assert.equal(await first.locator('.toast').innerText(),'Нельзя добавить столько единиц товара. Проверьте остаток и количество в корзине.');
  await desktop.close();
  // During a frontend-first rollout the older detail API can still return a
  // warehouse sum. A matching cart response must immediately lower the shown
  // quantity and final button limit, without waiting for a deployed Worker.
  const mixed=await getContext('stock-mixed',{width:390,height:844}),old=await mixed.newPage();
  await old.route(api+'/products/test-acer-battery',async route=>{
    const response=await route.fetch(),detail=await response.json();
    detail.variants.find(v=>v.id==='fixture_variant_small').available_quantity=4;
    await route.fulfill({response,json:detail});
  });
  await old.goto(origin+'/product/test-acer-battery?sku=FIXTURE-101');
  await old.locator('.product-stock-status').getByText('В наличии: 4 шт.',{exact:true}).waitFor();
  await add(old,200);await count(old,1);
  await old.locator('.product-stock-status').getByText('В наличии: 2 шт.',{exact:true}).waitFor();
  await add(old,200);await count(old,2);assert.equal(await purchase(old).isDisabled(),true);
  await mixed.close();
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders').get().n,0);
  assert.deepEqual(errors,[]);assert.deepEqual(denied,[]);
  console.log('Chromium: split stock in exact search, SKU detail, base detail and cart; stale second tab recovered (409); legacy PDP capped by cart response. No orders, payments, remote requests or page errors.');
} finally {
  await browser?.close();await storefront?.close();
  await new Promise(resolve=>apiServer.close(resolve));
  globalThis.fetch=originalFetch;
  await rm(dir,{recursive:true,force:true});
}
