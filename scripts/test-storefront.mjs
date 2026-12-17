import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { env, sqlite, startFixtureServer } from '../backend/tests/helpers/store-fixture.mjs';

const temp = await mkdtemp(join(tmpdir(), 'binote-store-test-'));
const apiServer = await startFixtureServer();
const api = `http://127.0.0.1:${apiServer.address().port}/api/v1`;
let storefront, browser;
const viewportCases = [[320,568], [390,844], [667,375], [768,1024], [850,800], [851,800], [1024,768], [1440,900], [1900,800], [1920,1080]];
const userMail = 'storefront@example.test';
const password = 'local test password 2026';
const ready = (page, locator) => page.locator(locator).first().waitFor({ state: 'visible', timeout: 8000 });

try {
  execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'prebuild'], { stdio: 'inherit' });
  process.env.VITE_API_BASE_URL = api;
  await build({ build: { outDir: temp, emptyOutDir: true }, logLevel: 'warn' });
  storefront = await preview({ build: { outDir: temp }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'warn' });
  const origin = `http://127.0.0.1:${storefront.httpServer.address().port}`;
  env.CORS_ORIGINS = origin;
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote'],
  });
  const open = async (viewport, token) => {
    const context = await browser.newContext({ viewport });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === origin || url.origin === new URL(api).origin ? route.continue() : route.abort();
    });
    await context.addInitScript(accessToken => {
      localStorage.setItem('binote-cookie-choice', 'necessary');
      if (accessToken && !sessionStorage.getItem('binote-access-token')) sessionStorage.setItem('binote-access-token', accessToken);
    }, token);
    return context;
  };
  const context = await open({ width: 390, height: 844 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text()); });
  await page.goto(origin + '/search?q=FIXTURE-100-B');
  await ready(page, '.search-result-card');
  assert.equal(await page.locator('.search-result-card').count(), 1);
  await page.locator('.search-result-title').click();
  await ready(page, '.detail-content h1');
  await page.goBack();
  await ready(page, '.search-result-card');
  await page.goForward();
  await ready(page, '.product-variant-select select');
  await page.goto(origin + '/product/test-acer-battery');
  await ready(page, '.product-variant-select select');
  assert.match(page.url(), /\/product\/test-acer-battery$/);
  assert.equal(await page.locator('.product-variant-select select').count(), 1);
  assert.match(await page.locator('.spec-list').innerText(), /4000 mAh/);
  await page.locator('.detail-image img').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'В избранное', exact: true }).click();
  await page.getByRole('button', { name: 'Сравнить', exact: true }).click();
  await page.goto(origin + '/favorites');
  await ready(page, '.favorites-product-card');
  await page.reload();
  await ready(page, '.favorites-product-card');
  await page.goto(origin + '/compare');
  await ready(page, '.comparison-product');
  await page.getByText('4000 mAh', { exact: true }).waitFor();
  await page.goto(origin + '/product/missing-product');
  await page.getByRole('heading', { name: 'Товар не найден' }).waitFor();
  assert.match(page.url(), /\/product\/missing-product$/);

  await page.goto(origin + '/register');
  await page.locator('#register-email').fill(userMail);
  await page.locator('#register-password').fill(password);
  await page.locator('#register-name').fill('Мария Тестовая');
  await page.locator('.auth-consent input').check();
  await page.getByRole('button', { name: 'Зарегистрироваться' }).click();
  await page.getByText('Здравствуйте, Мария!', { exact: true }).waitFor();
  const token = await page.evaluate(() => sessionStorage.getItem('binote-access-token'));
  assert.ok(token);
  await page.goto(origin + '/product/test-acer-battery');
  await ready(page, '.product-variant-select select');
  await page.locator('.product-variant-select select').selectOption('fixture_variant_small');
  await page.getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.getByRole('button', { name: 'Открыть корзину · 1 шт.' }).click();
  await page.getByRole('button', { name: 'Увеличить количество: FIXTURE-101' }).click();
  await page.locator('.cart-quantity output').filter({ hasText: '2' }).waitFor();
  await page.getByRole('button', { name: 'Очистить' }).click();
  await ready(page, '.cart-empty-screen');
  await page.reload();
  await ready(page, '.cart-empty-screen');
  const putInCart = async () => {
    const result = await fetch(api + '/cart/items', { method:'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: 'fixture_battery', variantId: 'fixture_variant_small', quantity: 1 }) });
    assert.equal(result.status, 200);
  };
  await putInCart();
  await page.goto(origin + '/checkout');
  await page.getByLabel('Телефон').fill('+79001112233');
  await page.getByLabel('Комментарий к заказу').fill('Тестовый комментарий');
  await page.getByRole('button', { name: 'Создать заказ' }).click();
  await ready(page, '.order-detail-status');
  const orderPath = new URL(page.url()).pathname;
  assert.match(orderPath, /^\/account\/orders\/[^/]+$/);
  await page.getByRole('button', {name:'Оплатить через ЮKassa'}).click();
  await page.getByRole('alert').filter({hasText:'Платёжный провайдер не настроен'}).waitFor();
  await page.reload();
  await ready(page, '.order-detail-status');
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  await page.goto(origin + '/account?tab=orders');
  await ready(page, '.account-order-card');
  assert.equal(await page.locator('.account-order-card').count(), 1);
  await page.getByRole('button', { name:'Подробнее →' }).click();
  await ready(page, '.order-detail-status');
  assert.equal(new URL(page.url()).pathname, orderPath);
  await context.close();

  // Ordinary buyers cannot see staff orders; a permitted account can fulfil one.
  const customerAdmin = await open({ width: 390, height: 844 }, token);
  const blockedStaff = await customerAdmin.newPage();
  await blockedStaff.goto(origin + '/admin');
  await blockedStaff.getByRole('heading', { name: 'Недостаточно прав' }).waitFor();
  await customerAdmin.close();
  const staffLogin = await fetch(api + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'staff@example.test', fullName: 'Проверочный Администратор', password }) });
  assert.equal(staffLogin.status, 201);
  const staff = await staffLogin.json();
  assert.equal((await fetch(api + '/auth/bootstrap/super-admin', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Bootstrap-Secret': env.BOOTSTRAP_ADMIN_SECRET }, body: JSON.stringify({ email: staff.user.email }) })).status, 200);
  // Model an already-paid order in the local fixture. No payment provider is contacted.
  sqlite.prepare("UPDATE orders SET status='confirmed',payment_status='paid' WHERE id=?").run(orderPath.split('/').pop());
  const staffContext = await open({ width: 320, height: 568 }, staff.accessToken);
  const admin = await staffContext.newPage();
  admin.on('pageerror', error => errors.push(error.message));
  await admin.goto(origin + '/admin');
  // Wait for live server data: native selects grow to fit their loaded options if unconstrained.
  await admin.locator('.admin-catalog-row').filter({ hasText: 'FIXTURE-100-B' }).waitFor();
  await admin.getByLabel('Товар для добавления варианта').selectOption('fixture_battery');
  await admin.locator('.admin-image-manager select').selectOption('fixture_battery');
  await admin.locator('.admin-image-manager input[type=file]').waitFor();
  await admin.evaluate(() => document.fonts.ready);
  const catalogLayout = await admin.evaluate(() => {
    const width = document.documentElement.clientWidth;
    return {
      width, scrollWidth: document.documentElement.scrollWidth,
      clippedControls: Array.from(document.querySelectorAll('.admin-header button,.admin-catalog-section button,.admin-catalog-section input,.admin-catalog-section select')).flatMap(element => {
        const box = element.getBoundingClientRect();
        return box.width && (box.left < -1 || box.right > width + 1) ? [element.className || element.parentElement.textContent.trim().slice(0, 60)] : [];
      }),
    };
  });
  assert.equal(catalogLayout.scrollWidth, catalogLayout.width, JSON.stringify(catalogLayout));
  assert.deepEqual(catalogLayout.clippedControls, []);
  await admin.getByRole('button', { name:'На сайт', exact:true }).click({ trial: true });
  await admin.getByRole('button', { name:'Заказы', exact:true }).click();
  await ready(admin, '.staff-order-card');
  assert.equal(await admin.locator('.staff-order-card').count(), 1);
  assert.equal(await admin.getByRole('button', { name:'Аналитика', exact:true }).count(), 0);
  await admin.getByRole('button', { name:'Открыть', exact:true }).click();
  await admin.getByText('Комментарий покупателя: Тестовый комментарий', {exact:true}).waitFor();
  await admin.getByRole('button', { name:'Начать обработку', exact:true }).click();
  await admin.getByLabel('Трек-номер (необязательно)').fill('LOCAL-TRACK-1');
  await admin.getByRole('button', { name:'Отметить отправку', exact:true }).click();
  await admin.getByRole('button', { name:'Отметить получение', exact:true }).click();
  await admin.locator('.staff-order-card').getByText('Получен', {exact:true}).waitFor();
  assert.equal(sqlite.prepare('SELECT status FROM shipments WHERE order_id=?').get(orderPath.split('/').pop()).status,'delivered');
  await staffContext.close();

  const guest = await open({ width: 390, height: 844 });
  const guestPage = await guest.newPage();
  await guestPage.goto(origin + orderPath + '?payment=return');
  await guestPage.getByRole('button', {name:'Войти',exact:true}).click();
  await guestPage.getByRole('button', {name:'Войти по почте и паролю'}).click();
  await guestPage.getByLabel('Электронная почта').fill(userMail);
  await guestPage.getByLabel('Пароль').fill(password);
  await guestPage.getByRole('button', {name:'Войти',exact:true}).click();
  await ready(guestPage, '.order-detail-status');
  assert.equal(new URL(guestPage.url()).pathname, orderPath);
  await guest.close();
  await putInCart();

  const routes = [
    ['/', '.category-grid .category-card'], ['/catalog', '.catalog-sidebar button'], ['/products', '.listing-card'],
    ['/product/test-acer-battery', '.product-variant-select'], ['/cart', '.customer-cart-product'],
    ['/checkout', '.checkout-fields'], [orderPath, '.order-detail-status'], ['/account?tab=profile', '.account-form-card'],
    ['/account?tab=orders', '.account-order-card'], ['/login', '.auth-admin-link'], ['/register', '.register-auth-card'],
    ['/contacts', '.map-link'], ['/admin-preview', '.admin-header'], ['/404', '.not-found-home'],
  ];
  for (const [width,height] of viewportCases) {
    const viewport = await open({ width,height }, token);
    const tab = await viewport.newPage();
    tab.on('pageerror', error => errors.push(error.message));
    for (const [path, selector] of routes) {
      await tab.goto(origin + path, { waitUntil: 'domcontentloaded' });
      await ready(tab, selector);
      await tab.evaluate(() => document.fonts.ready);
      const clipped = await tab.evaluate(() => {
        const bounds = document.documentElement.clientWidth;
        const elements = [...document.querySelectorAll('button, input, select, textarea, main a')];
        return elements.flatMap(element => {
          const box = element.getBoundingClientRect();
          if (!box.width || !box.height || getComputedStyle(element).visibility === 'hidden') return [];
          if (element.closest('.comparison-scroll,.admin-sidebar,.admin-table,.admin-catalog-table,.admin-import-preview')) return [];
          if (box.left >= -2 && box.right <= bounds + 2) return [];
          return [element.getAttribute('aria-label') || element.textContent.trim().slice(0,40) || element.className];
        });
      });
      assert.deepEqual(clipped, [], `${width}×${height} ${path}: clipped controls`);
      if (path === '/') {
        await tab.getByRole('button', {name:'Переходники для подключения внешних устройств'}).scrollIntoViewIfNeeded();
        await tab.getByRole('button', {name:'Переходники для подключения внешних устройств'}).click();
        await ready(tab, '.catalog-sidebar');
      }
      if(path === '/login') await tab.locator('.auth-admin-link').click({ trial: true });
    }
    await viewport.close();
  }
  assert.deepEqual(errors, []);
  const redirects = await readFile(new URL('../public/_redirects',import.meta.url), 'utf8');
  assert.match(redirects,/^\/product\/\* \/ 200$/m);
  assert.match(redirects,/^\/account\/orders\/\* \/ 200$/m);
  await assert.rejects(readFile(new URL('../public/404.html',import.meta.url)), {code:'ENOENT'});
  const vercel = JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.ok(vercel.rewrites.some(item => item.source === '/account/orders/:id' && item.destination === '/'));
  console.log(`Chromium: main commerce flows, direct links, and ${routes.length} screens × ${viewportCases.length} viewports passed`);
} finally {
  await browser?.close();
  await storefront?.close();
  await new Promise(resolve => apiServer.close(resolve));
  await rm(temp, { recursive: true, force: true });
}
