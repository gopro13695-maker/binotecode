import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { env, fixtureHostedCheckout, sqlite, startFixtureServer } from '../backend/tests/helpers/store-fixture.mjs';

const dir = await mkdtemp(join(tmpdir(), 'binote-checkout-tabs-'));
const server = await startFixtureServer();
const apiOrigin = 'http://127.0.0.1:' + server.address().port;
const api = apiOrigin + '/api/v1';
Object.assign(env, fixtureHostedCheckout);
let browser, storefront;
const blocked = [], errors = [];
const fetchSynthetic = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.origin !== apiOrigin || /\/orders\/[^/]+\/payment$/.test(url.pathname)) {
    blocked.push(url.pathname);
    throw new Error('Forbidden network request in checkout fixture');
  }
  return fetchSynthetic(input, init);
};
try {
  execFileSync(process.execPath, [process.env.npm_execpath, 'run', 'prebuild'], { stdio: 'inherit' });
  process.env.VITE_API_BASE_URL = api;
  await build({ build: { outDir: dir, emptyOutDir: true }, logLevel: 'warn' });
  storefront = await preview({ build: { outDir: dir }, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'warn' });
  const origin = 'http://127.0.0.1:' + storefront.httpServer.address().port;
  env.CORS_ORIGINS = origin;
  const reg = await fetch(api + '/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'checkout-tabs@example.test', password: 'Local checkout test password 2026', fullName: 'Проверочный Покупатель' }),
  });
  assert.equal(reg.status, 201);
  const { accessToken, user } = await reg.json();
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--no-zygote'],
  });
  async function tab() {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (!([origin, apiOrigin].includes(url.origin)) || /\/orders\/[^/]+\/payment$/.test(url.pathname)) {
        blocked.push(url.pathname);
        return route.abort();
      }
      return route.continue();
    });
    await context.addInitScript(token => {
      sessionStorage.setItem('binote-access-token', token);
      localStorage.setItem('binote-cookie-choice', 'necessary');
    }, accessToken);
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    return page;
  }
  const button = (p, name) => p.getByRole('button', { name, exact: true });
  const summary = p => p.locator('.checkout-summary');
  const comment = p => p.locator('.checkout-layout textarea');
  async function add(p, slug) {
    await p.goto(origin + '/product/' + slug);
    const [result] = await Promise.all([
      p.waitForResponse(r => r.url() === api + '/cart/items' && r.request().method() === 'POST'),
      button(p, 'Добавить в корзину').click(),
    ]);
    assert.equal(result.status(), 200);
  }
  async function openCheckout(p) {
    await p.goto(origin + '/cart');
    await button(p, 'Оформить заказ').click();
    await p.waitForURL('**/checkout');
    await p.waitForFunction(() => document.querySelector('.checkout-summary button[type=submit]')?.disabled === false);
  }
  async function place(p) {
    await p.locator('.checkout-phone input').fill('+7 900 000-00-01');
    const [response] = await Promise.all([
      p.waitForResponse(r => r.url() === api + '/checkout/orders' && r.request().method() === 'POST'),
      button(p, 'Создать заказ').click(),
    ]);
    assert.equal(response.status(), 201);
    await p.locator('.order-receipt').waitFor();
    return response.json();
  }

  const viewing = await tab(), working = await tab();
  await add(working, 'test-acer-legacy');
  await viewing.goto(origin + '/cart');
  await viewing.locator('.cart-product-info').getByText(/FIXTURE-200-L/).waitFor();
  await openCheckout(working);
  await comment(working).fill('Только для первого заказа');
  const first = await place(working);
  assert.equal(sqlite.prepare('SELECT comment FROM orders WHERE id=?').get(first.orderId).comment, 'Только для первого заказа');

  await add(working, 'test-professional-battery');
  await button(viewing, 'Оформить заказ').click();
  await viewing.getByRole('alert').getByText('Корзина изменилась. Проверьте товары перед оформлением.').waitFor();
  await summary(viewing).getByText(/FIXTURE-400-C/).waitFor();
  assert.equal(await summary(viewing).getByText(/FIXTURE-200-L/).count(), 0);
  await viewing.waitForFunction(() => document.querySelector('.checkout-summary button[type=submit]')?.disabled === false);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders WHERE user_id=?').get(user.id).n, 1, 'a quote refresh must not place a replacement order');

  await button(viewing, 'В корзину').click();
  await viewing.locator('.cart-product-info').getByText(/FIXTURE-400-C/).waitFor();
  await openCheckout(working);
  assert.equal(await comment(working).inputValue(), '', 'do not reuse comments from a completed order');
  const second = await place(working);
  assert.notEqual(second.orderId, first.orderId);
  assert.ok(!sqlite.prepare('SELECT comment FROM orders WHERE id=?').get(second.orderId).comment);
  await button(viewing, 'Оформить заказ').click();
  await viewing.getByText('В корзине пока нет товаров', { exact: true }).waitFor();
  assert.equal(await button(viewing, 'Создать заказ').count(), 0);
  assert.equal(sqlite.prepare('SELECT COUNT(*) AS n FROM orders WHERE user_id=?').get(user.id).n, 2);
  assert.deepEqual(blocked, []);
  assert.deepEqual(errors, []);
  console.log('Checkout tabs: recovered the new cart without placing an order; a later order does not inherit the previous comment.');
} finally {
  globalThis.fetch = fetchSynthetic;
  await browser?.close();
  await storefront?.close();
  await new Promise(resolve => server.close(resolve));
  await rm(dir, { recursive: true, force: true });
}
