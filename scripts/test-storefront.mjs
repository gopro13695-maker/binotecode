import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { env, sqlite, startFixtureServer, fixtureHostedCheckout } from '../backend/tests/helpers/store-fixture.mjs';

const temp = await mkdtemp(join(tmpdir(), 'binote-store-test-'));
// Only one SKU supplies structured capacity; the other must not inherit the base model's capacity.
sqlite.prepare('UPDATE product_variants SET attributes_json=? WHERE id=?')
  .run(JSON.stringify({ 'Емкость аккумулятора': { value: 5200, unit: 'mAh' } }), 'fixture_variant_large');
const apiServer = await startFixtureServer();
const api = `http://127.0.0.1:${apiServer.address().port}/api/v1`;
let storefront, browser, paymentAttempts = 0;
const viewportCases = [[320,568], [390,844], [568,320], [667,375], [768,1024], [850,800], [851,800], [1024,768], [1280,900], [1440,900], [1900,800], [1920,1080]];
const userMail = 'storefront@example.test';
const password = 'local test password 2026';
const ready = (page, locator) => page.locator(locator).first().waitFor({ state: 'visible', timeout: 8000 });

async function controlBox(control) {
  return control.evaluate(node => {
    const visual = node.getBoundingClientRect();
    const group = node.querySelector('.control-group').getBoundingClientRect();
    const label = node.querySelector('.control-label');
    const icon = node.querySelector('.control-icon');
    const text = document.createRange();
    const labelShown = label?.getBoundingClientRect().width > 0;
    if (labelShown) text.selectNodeContents(label);
    const style = getComputedStyle(node);
    return {
      width: visual.width, height: visual.height, top: visual.top, right: visual.right, left: visual.left,
      centerX: group.x + group.width / 2 - (visual.x + visual.width / 2),
      centerY: group.y + group.height / 2 - (visual.y + visual.height / 2),
      font: style.fontSize, tracking: parseFloat(style.letterSpacing), tone: node.dataset.tone,
      lineCount: labelShown ? new Set([...text.getClientRects()].map(rect => rect.top)).size : 0,
      actualGap: icon && labelShown ? label.getBoundingClientRect().left - icon.getBoundingClientRect().right : null,
      groupGap: parseFloat(getComputedStyle(node.querySelector('.control-group')).columnGap),
      background: style.backgroundColor, color: style.color,
    };
  });
}

async function checkStoreControl(control, { centered = true, oneLine = true } = {}) {
  const box = await controlBox(control);
  const title = await control.textContent() || await control.getAttribute('aria-label');
  assert.ok(box.width >= 44 && box.height >= 44, `${title}: control below 44px`);
  assert.ok(!centered || Math.abs(box.centerX) <= 1.5, `${title}: icon/label horizontal center shift ${box.centerX}px`);
  assert.ok(Math.abs(box.centerY) <= 1.5, `${title}: icon/label vertical center shift ${box.centerY}px`);
  assert.ok(!oneLine || box.lineCount <= 1, `${title}: awkward line break`);
  assert.ok(box.actualGap == null || Math.abs(box.actualGap - box.groupGap) < 1.1, `${title}: wrong label/icon gap`);
  return box;
}

async function checkProductControls(page) {
  const select = page.locator('.product-variant-select select');
  const actions = page.locator('.detail-bottom');
  const [before, after] = await Promise.all([select.boundingBox(), actions.boundingBox()]);
  assert.ok(before.y + before.height <= after.y, 'SKU selector must precede the purchase area without overlap');
  assert.equal(await actions.evaluate(node => getComputedStyle(node).position), 'static');
  for (const block of ['start', 'center', 'end']) {
    const usable = await select.evaluate((node, block) => {
      node.scrollIntoView({ block, behavior: 'instant' });
      const box = node.getBoundingClientRect();
      return [box.top + 3, box.top + box.height / 2, box.bottom - 3].every(y => document.elementFromPoint(box.left + box.width / 2, y) === node);
    }, block);
    assert.ok(usable, `${page.viewportSize().width}px: SKU selector receives direct hits after scrolling ${block}`);
  }
  await select.click();
  await page.keyboard.press('Escape');
  assert.ok(await select.evaluate(node => document.activeElement === node));
  const purchase = actions.getByRole('button', { name: 'Добавить в корзину' });
  assert.equal(await purchase.isDisabled(), true);
  const options = await select.locator('option').evaluateAll(nodes => nodes.filter(node => node.value).map(node => node.textContent));
  assert.equal(new Set(options).size, 2, 'SKU labels must identify distinct options');
  assert.ok(options.every(label => !label.includes('₽')), 'option text should not duplicate the longer live price');
  const stock = [];
  for (const [sku, price] of [['fixture_variant_small', '5990'], ['fixture_variant_large', '7590']]) {
    await select.selectOption(sku);
    assert.equal((await page.locator('.detail-price').innerText()).replace(/\D/g, ''), price);
    stock.push(await page.locator('.product-stock-status').innerText());
    const shown = await page.locator('.variant-display > span').evaluate(node => {
      const text = document.createRange();
      text.selectNodeContents(node);
      const { left, right } = node.getBoundingClientRect();
      return { label: node.textContent, fits: [...text.getClientRects()].every(rect => rect.left >= left - 1 && rect.right <= right + 1) };
    });
    assert.ok(shown.fits, 'selected variant must fit entirely in the closed control');
    assert.equal(shown.label, await select.locator('option:checked').textContent());
    const shownSpecs = await page.locator('.detail-content > .spec-list').innerText();
    const base = page.locator('.base-product-specs');
    assert.equal(await base.getAttribute('open'), null, 'selected SKU must not automatically show base-only specs');
    if (sku === 'fixture_variant_large') {
      assert.match(shownSpecs, /FIXTURE-102/);
      assert.match(shownSpecs, /5200 mAh/);
      assert.doesNotMatch(await base.textContent(), /4000 mAh/, 'structured SKU capacity overrides the base counterpart');
    } else {
      assert.match(shownSpecs, /FIXTURE-101/);
      assert.doesNotMatch(shownSpecs, /mAh/, 'a missing SKU attribute must not be inferred');
      assert.match(await base.textContent(), /4000 mAh/, 'the source model spec remains available');
    }
    await purchase.click({ trial: true });
  }
  assert.ok(stock.every(text => /^В наличии: [1-9]\d* шт\.$/.test(text)));
  assert.notEqual(stock[0], stock[1], 'availability must follow the selected SKU');
  await page.getByText('Характеристики базовой модели', { exact: true }).click();
  assert.match(await page.locator('.base-product-specs[open]').innerText(), /15.4 V/, 'shared base attributes can still be inspected explicitly');
  const primary = await checkStoreControl(purchase);
  assert.equal(primary.tone, 'primary');
  if (page.viewportSize().width <= 620) {
    const area = await page.locator('.detail-actions').boundingBox();
    assert.ok(Math.abs(primary.width - area.width) < 1, 'phone purchase action takes its own complete row');
  }
  const inCartAction = actions.getByRole('button', { name: /^Открыть корзину/ });
  assert.equal(await inCartAction.count(), 0, 'quantity in a different SKU must not be attributed to the selected SKU');
  assert.ok(await page.getByRole('button', { name: 'Корзина, 1 шт.' }).isVisible(), 'header continues to show all cart items');
  await select.selectOption('fixture_variant_small');
  assert.match(await inCartAction.innerText(), /В корзине: 1 шт\./);
  const inCart = await checkStoreControl(inCartAction);
  const catalog = await checkStoreControl(actions.getByRole('button', { name: 'Каталог', exact: true }));
  assert.ok(inCart.top < catalog.top, 'existing cart status belongs to the purchase group rather than a separate navigation row');
  for (const name of ['Сравнить', 'В избранное']) await checkStoreControl(actions.getByRole('button', { name, exact: true }));
}

async function checkVisibleCardDetails(page) {
  const cards = page.locator('.listing-card');
  await cards.first().waitFor();
  const details = await cards.evaluateAll(items => items.map(card => {
    const main = card.querySelector('.listing-main');
    const bounds = main.getBoundingClientRect();
    const controls = card.querySelector('.listing-controls').getBoundingClientRect();
    return [...main.querySelectorAll('.listing-name, .listing-stock, .listing-variant-detail')].map(node => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter(rect => rect.width && rect.height);
      return { text: node.textContent, fullyVisible: rects.length > 0 && rects.every(rect =>
        rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 &&
        rect.top >= bounds.top - 1 && rect.bottom <= Math.min(bounds.bottom, controls.top) + 1) };
    });
  }));
  assert.ok(details.length > 0 && details.every(card => card.length >= 2 && card.every(detail => detail.fullyVisible)),
    `${page.viewportSize().width}px ${new URL(page.url()).pathname}: ${JSON.stringify(details)}`);
}

async function checkCartActions(page, width) {
  const [catalog, clear] = await Promise.all((await page.locator('.cart-bottom button').all()).map(button => checkStoreControl(button)));
  assert.equal(catalog.top, clear.top, `${width}px: cart action top edges`);
  assert.equal(catalog.height, clear.height, `${width}px: cart action heights`);
  assert.equal(catalog.font, clear.font, `${width}px: cart action text sizes`);
  assert.ok(catalog.right <= clear.left, 'cart controls must not overlap');
  assert.equal(catalog.tone, 'quiet');
  assert.equal(clear.tone, 'danger');
  assert.equal(catalog.background, clear.background, 'secondary actions should read as a single quiet pair');
  const checkout = await checkStoreControl(page.getByRole('button', { name: 'Оформить заказ' }));
  assert.equal(checkout.tone, 'primary');
  assert.notEqual(checkout.background, catalog.background);
  for (const button of await page.locator('.cart-quantity button').all()) await checkStoreControl(button);
  if (width > 620 && width <= 850) {
    const thumbnail = await page.locator('.cart-product-image').first().boundingBox();
    assert.ok(thumbnail.width <= 145 && thumbnail.height >= thumbnail.width * .65, 'tablet thumbnail must be contained, not an ultra-wide crop');
  }
}

async function checkFallbackTiles(page) {
  const layouts = await page.locator('.category-card-generic').evaluateAll(nodes => nodes.map(tile => {
    const cue = tile.querySelector('.category-cue svg');
    const caption = tile.querySelector('.category-cue-link');
    const bounds = tile.getBoundingClientRect();
    const glyph = cue.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(caption);
    return {
      icon: glyph.width >= 18 && glyph.height >= 18 && glyph.top >= bounds.top && glyph.bottom <= bounds.bottom,
      caption: parseFloat(getComputedStyle(caption).fontSize),
      fits: [...range.getClientRects()].every(rect => rect.left >= bounds.left - 1 && rect.right <= bounds.right + 1 && rect.bottom <= bounds.bottom + 1),
    };
  }));
  assert.equal(layouts.length, 3, 'all placeholder-art categories are present');
  assert.ok(layouts.every(tile => tile.icon && tile.fits && tile.caption <= 14), page.viewportSize().width + 'px: ' + JSON.stringify(layouts));
  const canonicalTitle = 'Дополнительные аксессуары для рабочих станций';
  const compact = page.getByRole('button', { name: canonicalTitle });
  if (page.viewportSize().width <= 350) {
    assert.ok(await compact.locator('.category-title-compact').isVisible());
    assert.match(await compact.locator('.category-title-compact').innerText(), /^Аксессуары для рабочих станций$/);
  }
  assert.equal(await compact.getAttribute('aria-label'), canonicalTitle);
}

async function checkHeader(page) {
  const width = page.viewportSize().width;
  const search = await page.locator('.store-search').evaluate(form => {
    const glyph = form.querySelector('svg').getBoundingClientRect();
    const input = form.querySelector('input');
    const header = form.closest('header');
    return { gap: input.getBoundingClientRect().left - glyph.right, alignment: getComputedStyle(input).textAlign,
      rows: getComputedStyle(header).gridTemplateRows.split(' ').length,
      height: form.getBoundingClientRect().height, headerHeight: header.getBoundingClientRect().height,
      border: getComputedStyle(form).borderTopWidth };
  });
  assert.equal(search.rows, width > 620 ? 1 : 2, 'store header should have no unused row');
  if (width >= 1900) {
    assert.deepEqual([search.height, search.headerHeight, search.border, search.alignment], [76, 100, '2px', 'center']);
    const cart = page.locator('.store-header .store-cart-button');
    const catalog = page.locator('.store-catalog-shortcut');
    const cartBox = await checkStoreControl(cart);
    const catalogBox = await checkStoreControl(catalog);
    assert.ok(cartBox.width >= 150 && cartBox.height === 76 && cartBox.font === '24px');
    assert.ok(catalogBox.width >= 132 && catalogBox.height === 76 && catalogBox.font === '24px');
    assert.equal(await cart.locator('.control-label').innerText(), 'Корзина');
    const pointerSearch = page.getByRole('button', { name: 'Найти', exact: true });
    assert.equal((await pointerSearch.boundingBox()).width, 52);
    assert.equal((await page.locator('.store-menu-button').boundingBox()).height, 76);
    const rails = await page.locator('.store-header :is(.wordmark, .store-search, .store-header-tools > *)').evaluateAll(nodes => nodes.map(node => {
      const box = node.getBoundingClientRect();
      return { left: box.left, right: box.right };
    }));
    assert.ok(rails.every((node, index) => node.left >= 0 && node.right <= width && (index === 0 || node.left - rails[index - 1].right >= 12)),
      'wide controls respect DOM order and offer at least 12px of non-overlapping clearance');
    for (const control of await page.locator('.store-header-tools .store-button:visible').all()) {
      await checkStoreControl(control);
      const clipped = await control.evaluate(button => {
        const edge = button.getBoundingClientRect();
        const label = button.querySelector('.control-label');
        const text = document.createRange();
        if (label) text.selectNodeContents(label);
        const badge = button.querySelector('.control-badge');
        const pieces = [...(label ? text.getClientRects() : []), ...(badge ? [badge.getBoundingClientRect()] : [])];
        return pieces.some(rect => rect.left < edge.left + 8 || rect.right > edge.right - 8 || rect.top < edge.top + 8 || rect.bottom > edge.bottom - 8);
      });
      assert.ok(!clipped, `wide pill content must clear its outline: ${await control.getAttribute('aria-label') || await control.innerText()}`);
    }
    return;
  }
  assert.ok(search.gap >= 8 && search.gap <= 12 && ['left','start'].includes(search.alignment), 'compact search glyph and input should begin together on one rail');
  for (const control of await page.locator('.store-header-tools .store-button:visible').all()) await checkStoreControl(control);
  const [wordmark, heading] = await Promise.all([page.locator('.store-header .wordmark').boundingBox(), page.locator('.home-intro h1').boundingBox()]);
  assert.ok(Math.abs(wordmark.x - heading.x) <= 1, 'store rail and homepage content share the same left edge');
  assert.equal(await page.locator('.home-reference-actions').count(), 0, 'compact home still has its original composition');
}

const archiveHomeOrder = [
  'Материнские платы', 'Клавиатуры', 'Вентиляторы и кулеры', 'Шлейфы',
  'Корпусные детали', 'Блоки питания', 'Экраны и матрицы', 'Аккумуляторы',
];
async function checkWideHome(page) {
  const tiles = page.locator('.category-card');
  assert.equal(await page.locator('.home-intro').count(), 0);
  assert.equal(await page.getByRole('heading', { name: 'Комплектующие', level: 1 }).count(), 1);
  const categories = await tiles.evaluateAll(items => items.map(item => ({
    name: item.getAttribute('aria-label'), x: item.offsetLeft, y: item.offsetTop, width: item.offsetWidth, height: item.offsetHeight,
  })));
  assert.deepEqual(categories.slice(0, 8).map(item => item.name), archiveHomeOrder);
  assert.equal(categories.length, 11, 'real categories beyond the reference have not been removed');
  assert.equal(categories[0].x, 30);
  assert.equal(categories[0].y, 30);
  assert.equal(new Set(categories.slice(0, 8).map(item => item.y)).size, 2);
  assert.ok(categories.slice(0, 8).every(item => Math.abs(item.width - item.height) <= 1));
  if (page.viewportSize().width >= 1920) assert.equal(categories[0].width, 450);
  const actions = page.locator('.home-reference-actions');
  const catalog = actions.getByRole('button', { name: 'Открыть каталог' });
  const cart = actions.getByRole('button', { name: /^Корзина/ });
  const [home, headerCatalog, headerCart] = await Promise.all([
    page.locator('.home-screen').boundingBox(), page.locator('.store-catalog-shortcut').boundingBox(), page.locator('.store-header .store-cart-button').boundingBox(),
  ]);
  for (const button of [headerCatalog, headerCart]) {
    assert.ok(button.y >= 0 && button.y + button.height < page.viewportSize().height);
    assert.ok(button.width >= 44 && button.height >= 44);
  }
  await page.locator('.store-catalog-shortcut').click({ trial: true });
  await page.locator('.store-header .store-cart-button').click({ trial: true });
  const row = await actions.boundingBox();
  const lastOriginalBottom = categories[7].y + home.y + categories[7].height;
  const nextRowTop = categories[8].y + home.y;
  assert.ok(row.y > lastOriginalBottom && row.y + row.height < nextRowTop, 'wide navigation occupies its own row between reachable categories');
  assert.equal(await actions.evaluate(node => getComputedStyle(node).position), 'static');
  assert.equal((await checkStoreControl(catalog)).background, 'rgb(3, 117, 255)');
  assert.equal((await checkStoreControl(cart)).background, 'rgb(30, 30, 30)');
  await tiles.nth(7).focus();
  await page.keyboard.press('Tab');
  assert.ok(await catalog.evaluate(node => document.activeElement === node), 'keyboard order follows the layout after the original tiles');
  await catalog.click({ trial: true });
  await page.keyboard.press('Tab');
  assert.ok(await cart.evaluate(node => document.activeElement === node));
  await cart.click({ trial: true });
  await page.keyboard.press('Tab');
  assert.ok(await tiles.nth(8).evaluate(node => document.activeElement === node), 'added categories still follow in keyboard order');
}

async function checkKeyboardFocus(page, control) {
  await control.focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await control.evaluate(node => node === document.activeElement));
  assert.deepEqual(await control.evaluate(node => {
    const style = getComputedStyle(node);
    return [style.outlineStyle, style.outlineWidth, style.outlineColor];
  }), ['solid', '3px', 'rgb(25, 94, 201)']);
}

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
  const open = async (viewport, token, withCookie = false) => {
    const context = await browser.newContext({ viewport });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(api).origin && /\/orders\/[^/]+\/payment$/.test(url.pathname) && route.request().method() === 'POST') {
        paymentAttempts++;
        return route.abort();
      }
      return url.origin === origin || url.origin === new URL(api).origin ? route.continue() : route.abort();
    });
    await context.addInitScript(({ accessToken, withCookie }) => {
      if (!withCookie) localStorage.setItem('binote-cookie-choice', 'necessary');
      if (accessToken && !sessionStorage.getItem('binote-access-token')) sessionStorage.setItem('binote-access-token', accessToken);
    }, { accessToken: token, withCookie });
    return context;
  };
  const context = await open({ width: 390, height: 844 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' && !message.text().includes('Failed to load resource')) errors.push(message.text()); });
  await page.goto(origin + '/search?q=FIXTURE-100-B');
  await ready(page, '.search-hit');
  assert.equal(await page.locator('.search-hit').count(), 1);
  await page.locator('.search-hit-main').click();
  await ready(page, '.detail-content h1');
  await page.goBack();
  await ready(page, '.search-hit');
  await page.goForward();
  await ready(page, '.product-variant-select select');
  await page.goto(origin + '/product/test-acer-battery');
  await ready(page, '.product-variant-select select');
  assert.match(page.url(), /\/product\/test-acer-battery$/);
  assert.equal(await page.locator('.product-variant-select select').count(), 1);
  assert.match(await page.locator('.base-product-specs .spec-list').innerText(), /4000 mAh/);
  await page.locator('.detail-image img').waitFor({ state: 'visible' });
  await page.getByRole('button', { name: 'В избранное', exact: true }).click();
  await page.getByRole('button', { name: 'Сравнить', exact: true }).click();
  await page.goto(origin + '/favorites');
  await ready(page, '.saved-hit');
  await page.reload();
  await ready(page, '.saved-hit');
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
  await page.getByText('Я даю отдельное согласие на обработку персональных данных.', { exact: true }).click();
  assert.equal(await page.getByRole('checkbox', { name: /согласие на обработку/ }).isChecked(), true);
  assert.equal(await page.getByRole('link', { name: 'Прочитать текст согласия' }).getAttribute('href'), '/privacy');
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
  await ready(page, '.store-empty');
  const catalogEmpty = await checkStoreControl(page.getByRole('button', { name: 'Открыть каталог', exact: true }));
  assert.equal(catalogEmpty.tone, 'primary');
  await page.reload();
  await ready(page, '.store-empty');
  const putInCart = async () => {
    const result = await fetch(api + '/cart/items', { method:'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify({ productId: 'fixture_battery', variantId: 'fixture_variant_small', quantity: 1 }) });
    assert.equal(result.status, 200);
  };
  await putInCart();
  await page.goto(origin + '/cart');
  await page.getByRole('button', { name: /Открыть товар: .*FIXTURE-101/ }).click();
  const cartVariant = page.getByRole('combobox', { name: 'Вариант товара' });
  await cartVariant.waitFor();
  assert.equal(await cartVariant.inputValue(), 'fixture_variant_small', 'cart line opens the exact SKU');
  await page.goto(origin + '/checkout');

  await page.getByRole('heading', { name: 'Онлайн-оплата временно недоступна' }).waitFor();
  assert.ok(await page.getByRole('button', { name: 'Создать заказ' }).isDisabled());
  assert.equal(sqlite.prepare('SELECT count(*) n FROM orders').get().n, 0);

  Object.assign(env, fixtureHostedCheckout);
  await page.reload();
  const checkout = page.getByRole('button', { name: 'Создать заказ' });
  const phone = page.getByLabel('Телефон');
  await checkout.click({ trial: true });
  await phone.fill('номер неизвестен');
  await checkout.click();
  await page.locator('#checkout-phone-error').waitFor();
  assert.equal(await phone.getAttribute('aria-invalid'), 'true');
  assert.ok(await phone.evaluate(node => document.activeElement === node));
  assert.equal(sqlite.prepare('SELECT count(*) n FROM orders').get().n, 0);

  await phone.fill('8 (900) 111-22-33');
  await page.getByLabel('Комментарий к заказу').fill('Тестовый комментарий');
  const variantStock = sqlite.prepare("UPDATE variant_inventory SET quantity_on_hand=? WHERE variant_id='fixture_variant_small'");
  const stockBefore = sqlite.prepare("SELECT quantity_on_hand FROM variant_inventory WHERE variant_id='fixture_variant_small'").get().quantity_on_hand;
  variantStock.run(0);
  await checkout.click();
  await page.getByRole('button', { name: 'В корзину', exact: true }).click();
  await page.getByText('Товара нет в наличии. Удалите его из корзины, чтобы продолжить.').waitFor();
  assert.ok(await page.getByRole('button', { name: 'Оформить заказ' }).isDisabled());
  assert.equal(sqlite.prepare('SELECT count(*) n FROM orders').get().n, 0);

  variantStock.run(stockBefore);
  await page.goto(origin + '/checkout');
  await checkout.click({ trial: true });
  await phone.fill('8 (900) 111-22-33');
  await page.getByLabel('Комментарий к заказу').fill('Тестовый комментарий');
  const price = sqlite.prepare("UPDATE product_variants SET price_kopecks=? WHERE id='fixture_variant_small'");
  price.run(919000);
  await checkout.click();
  await page.getByRole('alert').filter({ hasText: 'Цена заказа изменилась' }).waitFor();
  await page.locator('.checkout-total strong').filter({ hasText: /9\s190/ }).waitFor();
  const review = page.locator('.checkout-price-review dd');
  assert.deepEqual((await review.allTextContents()).map(text => text.replace(/\D/g, '')), ['5990', '9190']);
  assert.equal(await checkout.count(), 0, 'a price change replaces ordinary submit with explicit confirmation');
  assert.equal(sqlite.prepare('SELECT count(*) n FROM orders').get().n, 0);
  assert.equal(sqlite.prepare("SELECT quantity_reserved FROM variant_inventory WHERE variant_id='fixture_variant_small'").get().quantity_reserved, 0);

  // Lose the browser response after the server really commits. Only retry with the same key.
  const seen = [];
  await page.route(api + '/checkout/orders', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    seen.push(route.request().headers()['idempotency-key']);
    if (seen.length !== 1) return route.continue();
    const committed = await route.fetch();
    assert.equal(committed.status(), 201);
    return route.abort();
  });
  await page.getByRole('button', { name: 'Подтвердить цену' }).click();
  const retry = page.getByRole('button', { name: 'Повторить оформление' });
  await retry.waitFor();
  await retry.click();
  await ready(page, '.order-detail-status');
  assert.equal(seen.length, 2);
  assert.equal(seen[0], seen[1]);
  assert.equal(sqlite.prepare('SELECT count(*) n FROM orders').get().n, 1);
  const stored = sqlite.prepare('SELECT total_kopecks,customer_snapshot_json FROM orders').get();
  assert.equal(stored.total_kopecks, 919000);
  assert.equal(JSON.parse(stored.customer_snapshot_json).phone, '+79001112233');
  price.run(599000);
  const orderPath = new URL(page.url()).pathname;
  assert.match(orderPath, /^\/account\/orders\/[^/]+$/);
  const pay = page.getByRole('button', { name:'Оплатить через ЮKassa' });
  await pay.waitFor();
  assert.equal(await pay.count(), 1, 'the receipt exposes just one live payment action');
  const [receiptItems, receiptTotal] = await Promise.all([
    page.locator('.order-detail-content .order-detail-items').boundingBox(),
    page.locator('.order-detail-total').boundingBox(),
  ]);
  assert.ok(receiptTotal.y < receiptItems.y, 'unpaid phone receipts show payment before the item list');
  const [payBox, pickupBox] = await Promise.all([pay.boundingBox(), page.locator('.order-detail-total .pickup-details').boundingBox()]);
  assert.ok(payBox.y + payBox.height < pickupBox.y, 'the single payment action is above pickup details on phones');
  delete env.PAYMENT_PROVIDER;
  await page.reload();
  await page.getByText('Онлайн-оплата временно недоступна.', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name:'Оплатить через ЮKassa' }).count(), 0);
  assert.match(await page.locator('meta[name=robots]').getAttribute('content'), /noindex/);
  Object.assign(env, fixtureHostedCheckout);
  await page.goto(origin + '/account?tab=orders');
  await ready(page, '.account-order-card');
  assert.equal(await page.locator('.account-order-card').count(), 1);
  await page.getByRole('button', { name:'Подробнее →' }).click();
  await ready(page, '.order-detail-status');
  assert.equal(new URL(page.url()).pathname, orderPath);
  await context.close();

  const buyerJourney = await open({ width: 390, height: 844 });
  const skuPage = await buyerJourney.newPage();
  const variantDetails = api + '/products/fixture_battery';
  let releaseDetails;
  const detailsPending = new Promise(resolve => { releaseDetails = resolve; });
  await skuPage.route(variantDetails, async route => { await detailsPending; await route.continue(); }, { times: 1 });
  await skuPage.goto(origin + '/search?q=FIXTURE-102');
  const exactHit = skuPage.locator('.search-hit-main');
  await exactHit.waitFor();
  assert.equal(await exactHit.count(), 1);
  assert.match(await exactHit.locator('.listing-variant-status').innerText(), /Уточняем цену/);
  assert.equal(await exactHit.locator('.listing-price').count(), 0, 'never present a model-level minimum as an exact SKU price');
  releaseDetails();
  const exactPrice = exactHit.locator('.listing-price');
  await exactPrice.waitFor();
  assert.equal((await exactPrice.textContent()).replace(/\D/g, ''), '7590');
  assert.doesNotMatch(await exactPrice.textContent(), /от /i);
  assert.match(await exactHit.locator('.listing-stock').innerText(), /В наличии: 2 шт/);
  assert.match(await exactHit.locator('.listing-variant-detail').innerText(), /5200 mAh[\s\S]*FIXTURE-102/);
  await exactHit.click();
  const selectedSku = skuPage.getByRole('combobox', { name: 'Вариант товара' });
  await selectedSku.waitFor();
  await skuPage.waitForFunction(() => document.querySelector('.product-variant-select select')?.value === 'fixture_variant_large');
  assert.match(skuPage.url(), /[?]sku=FIXTURE-102$/);
  await skuPage.reload();
  await selectedSku.waitFor();
  await skuPage.waitForFunction(() => document.querySelector('.product-variant-select select')?.value === 'fixture_variant_large');
  await skuPage.getByRole('button', { name: 'Войти, чтобы добавить в корзину' }).click();
  await skuPage.getByRole('button', { name: 'Войти по почте и паролю' }).click();
  await skuPage.getByLabel('Электронная почта').fill(userMail);
  await skuPage.getByLabel('Пароль').fill(password);
  await skuPage.getByRole('button', { name: 'Войти', exact: true }).click();
  await selectedSku.waitFor();
  assert.equal(await selectedSku.inputValue(), 'fixture_variant_large');
  await skuPage.goto(origin + '/search?q=FIXTURE-10');
  const fuzzyHit = skuPage.locator('.search-hit-main').first();
  await fuzzyHit.waitFor();
  assert.match(await fuzzyHit.locator('.listing-price').innerText(), /^от/);
  assert.equal(await fuzzyHit.locator('.listing-variant-detail').count(), 0);
  await fuzzyHit.click();
  await selectedSku.waitFor();
  assert.equal(await selectedSku.inputValue(), '', 'a partial SKU query must never guess a variant');
  await buyerJourney.close();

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
    ['/', '.category-grid .category-card'], ['/catalog', '.brand-list .store-button'], ['/products', '.listing-card'],
    ['/search?q=FIXTURE-100-B', '.search-hit'], ['/search?q=ZZZ-no-match', '.store-state'],
    ['/product/test-acer-battery', '.product-variant-select'], ['/cart', '.customer-cart-product'],
    ['/checkout', '.checkout-fields'], [orderPath, '.order-detail-status'], ['/account?tab=profile', '.account-form-card'],
    ['/account?tab=orders', '.account-order-card'], ['/login', '.auth-admin-link'], ['/login/password', '.account-auth-submit'], ['/register', '.register-auth-card'],
    ['/contacts', '.map-link'], ['/warranty', '.warranty-return-start'], ['/admin-preview', '.admin-header'], ['/404', '.not-found-home'],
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
      if (path.startsWith('/product/')) await checkProductControls(tab);
      if (path === '/cart') await checkCartActions(tab, width);
      if (path === '/checkout') {
        const back = await checkStoreControl(tab.getByRole('button', { name: 'В корзину', exact: true }));
        const submit = await checkStoreControl(tab.getByRole('button', { name: 'Создать заказ', exact: true }));
        assert.equal(back.top, submit.top);
        assert.equal(back.height, submit.height);
        assert.equal(back.tone, 'secondary');
        assert.equal(submit.tone, 'primary');
      }
      if (path === '/login/password' || path === '/register') {
        const submit = tab.locator('.account-auth-submit');
        const button = await checkStoreControl(submit);
        assert.equal(button.tone, 'primary');
        assert.ok(button.tracking < 0, 'compact labels should not have extra tracking');
        if (path === '/login/password') await checkStoreControl(tab.locator('.account-auth-footer .store-button'));
      }
      if (path === '/account?tab=orders') {
        const selected = tab.locator('.account-tab[aria-current=page]');
        assert.equal((await checkStoreControl(selected)).background, 'rgb(233, 235, 228)');
        assert.equal((await checkStoreControl(tab.getByRole('button', { name: 'Выйти из аккаунта' }))).tone, 'quiet');
        for (const button of await tab.locator('.account-tab').all()) await checkStoreControl(button);
        if (width <= 390) {
          assert.equal(await tab.locator('.account-sidebar').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), 2);
          const card = tab.locator('.customer-order-card').first();
          const reference = card.locator('.customer-order-reference');
          const [identity, total] = await Promise.all([reference.boundingBox(), card.locator('.customer-order-price').boundingBox()]);
          assert.ok(identity.y + identity.height <= total.y, 'the whole first row is available to the order reference');
          assert.match(await reference.locator('time').getAttribute('datetime'), /^\d{4}-\d{2}-\d{2}T/);
          assert.equal(await reference.locator('time').evaluate(node => getComputedStyle(node).color), 'rgb(94, 97, 90)');
          const details = card.getByRole('button', { name: 'Подробнее →' });
          await checkStoreControl(details);
          await details.focus();
          await tab.keyboard.press('Enter');
          await ready(tab, '.order-detail-status');
          assert.equal(new URL(tab.url()).pathname, orderPath);
        }
      }
      if (path === '/warranty') {
        const help = tab.locator('.warranty-return-start');
        const call = help.getByRole('link', { name: 'Позвонить в магазин' });
        const email = help.getByRole('link', { name: 'Написать в магазин' });
        assert.equal(await call.getAttribute('href'), 'tel:+79251859612');
        assert.equal(await email.getAttribute('href'), 'mailto:binote.ru@yandex.ru');
        assert.ok((await call.boundingBox()).height >= 44 && (await email.boundingBox()).height >= 44);
        if (width <= 680) assert.ok((await help.boundingBox()).y < (await tab.locator('.warranty-main').boundingBox()).y, 'mobile returns show the original steps and actions before long text');
      }
      if (path === '/products') {
        const target = tab.locator('.listing-controls button').first();
        await checkStoreControl(target);
        const [art, strip] = await Promise.all([tab.locator('.listing-image').first().boundingBox(), tab.locator('.listing-controls').first().boundingBox()]);
        assert.ok(strip.y >= art.y + art.height, 'product-card actions must not cover the photograph');
        await checkKeyboardFocus(tab, target);
        const initial = await controlBox(target);
        await target.hover();
        const hover = await controlBox(target);
        assert.deepEqual([hover.left, hover.top, hover.width, hover.height], [initial.left, initial.top, initial.width, initial.height], 'pointer/focus styling cannot move the button');
        await target.click();
        assert.equal(await target.getAttribute('aria-pressed'), 'true');
        await target.click();
        assert.equal(await target.getAttribute('aria-pressed'), 'false');
        const filter = tab.getByRole('button', { name: 'Фильтры', exact: true });
        await checkStoreControl(filter);
        assert.equal(await filter.getAttribute('aria-expanded'), 'false');
        await filter.click();
        assert.equal(await filter.getAttribute('aria-expanded'), 'true');
        await tab.getByRole('button', { name: 'Применить', exact: true }).click();
        assert.equal(await filter.getAttribute('aria-expanded'), 'false');
        assert.ok(await filter.evaluate(node => node === document.activeElement), 'closing filters returns focus');
      }
      if (path === '/') {
        await checkHeader(tab);
        await checkFallbackTiles(tab);
        if (width >= 1900) await checkWideHome(tab);
        await tab.getByRole('button', {name:'Переходники для подключения внешних устройств'}).scrollIntoViewIfNeeded();
        await tab.getByRole('button', {name:'Переходники для подключения внешних устройств'}).click();
        await ready(tab, '.catalog-choices');
        assert.ok(await tab.getByRole('heading', { name: 'Бренды' }).isVisible());
      }
      if(path === '/login') await tab.locator('.auth-admin-link').click({ trial: true });
    }
    await viewport.close();
  }
  for (const [width, height] of [[320,568], [568,320], [667,375], [1440,900], [1920,1080]]) {
    const drawer = await open({ width, height });
    const tab = await drawer.newPage();
    await tab.goto(origin);
    const trigger = tab.getByRole('button', { name: 'Открыть меню' });
    await trigger.focus();
    await tab.keyboard.press('Enter');
    const menu = tab.getByRole('dialog', { name: 'Разделы сайта' });
    const close = menu.getByRole('button', { name: 'Закрыть меню' });
    await close.waitFor();
    assert.ok(await close.evaluate(node => document.activeElement === node), 'opening moves focus into menu');
    const menuHint = menu.locator('.store-menu-scroll-hint');
    if (height <= 568) {
      await menuHint.waitFor();
      assert.ok(await menu.locator('.store-menu-links').evaluate(node => node.scrollHeight > node.clientHeight));
      assert.ok((await menuHint.boundingBox()).y + (await menuHint.boundingBox()).height <= height);
    } else assert.equal(await menuHint.count(), 0, 'a tall menu never claims it needs scrolling');
    for (let step = 0; step < 14; step++) {
      await tab.keyboard.press('Tab');
      assert.ok(await menu.evaluate(node => node.contains(document.activeElement) || document.activeElement === document.body), 'no keyboard focus behind modal');
    }
    const top = (await close.boundingBox()).y;
    await menu.getByRole('button', { name: 'Настройки cookie' }).scrollIntoViewIfNeeded();
    assert.equal((await close.boundingBox()).y, top, 'menu header remains reachable');
    await tab.keyboard.press('Escape');
    await menu.waitFor({ state: 'hidden' });
    await tab.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === 'Открыть меню');
    await trigger.click();
    await menu.getByRole('button', { name: 'Настройки cookie' }).click();
    await tab.getByRole('dialog', { name: 'Мы используем куки' }).waitFor();
    await tab.getByRole('button', { name: 'Только необходимые' }).click();
    await tab.getByRole('dialog', { name: 'Мы используем куки' }).waitFor({ state: 'hidden' });
    assert.ok(await trigger.evaluate(node => node === document.activeElement), 'applying cookie choices restores the menu opener');

    // Exercise the handoff entirely by keyboard; a pointer click can change the browser's focus behavior.
    await tab.keyboard.press('Enter');
    await menu.waitFor();
    const settings = menu.getByRole('button', { name: 'Настройки cookie' });
    for (let step = 0; step < 14 && !(await settings.evaluate(node => node === document.activeElement)); step++) {
      await tab.keyboard.press('Tab');
    }
    assert.ok(await settings.evaluate(node => node === document.activeElement), 'Settings is reachable by Tab');
    await tab.keyboard.press('Enter');
    const cookie = tab.getByRole('dialog', { name: 'Мы используем куки' });
    await cookie.waitFor();
    await menu.waitFor({ state: 'hidden' });
    await tab.keyboard.press('Escape');
    await cookie.waitFor({ state: 'hidden' });
    assert.ok(await trigger.evaluate(node => node === document.activeElement), 'Escape from menu-opened cookie settings restores the menu opener');
    await drawer.close();
  }

  const edges = await open({ width: 320, height: 568 });
  await edges.addInitScript(() => localStorage.setItem('binote-compare-v1', JSON.stringify(['fixture_battery', 'fixture_legacy'])));
  const edge = await edges.newPage();
  await edge.goto(origin + '/catalog');
  const picker = edge.locator('.catalog-picker');
  await picker.click();
  const long = edge.getByRole('button', { name: 'Дополнительные аксессуары для рабочих станций' });
  assert.ok(await long.evaluate(node => {
    const text = node.querySelector('.control-label').firstChild;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 'Дополнительные'.length);
    return range.getClientRects().length === 1;
  }), 'long category wraps between words');
  const active = edge.locator('.catalog-sidebar [aria-pressed=true]');
  assert.equal(await active.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(233, 235, 228)');
  await long.click();
  assert.equal(await picker.getAttribute('aria-expanded'), 'false');
  assert.match(await picker.innerText(), /Дополнительные аксессуары/);
  await edge.goto(origin + '/compare');
  await ready(edge, '.comparison-product');
  assert.equal(await edge.locator('.comparison-product').count(), 2);
  const [firstCard, comparisonRegion] = await Promise.all([edge.locator('.comparison-product').first().boundingBox(), edge.locator('.comparison-scroll').boundingBox()]);
  assert.ok(firstCard.x + firstCard.width <= comparisonRegion.x + comparisonRegion.width - 6, 'the first comparison card fits the narrow viewport');
  assert.equal(await edge.locator('.comparison-category').first().isVisible(), false, 'narrow comparison does not split the category heading');
  const firstArt = edge.locator('.comparison-product-art').first();
  assert.ok(await firstArt.evaluate(frame => {
    const parent = frame.getBoundingClientRect();
    const child = frame.querySelector('img,.battery-product,.product-art').getBoundingClientRect();
    return child.left >= parent.left && child.right <= parent.right && child.top >= parent.top && child.bottom <= parent.bottom;
  }), 'comparison thumbnails fit their own frame');
  const comparisonHint = edge.locator('.comparison-scroll-hint');
  await comparisonHint.waitFor();
  const scroller = edge.getByRole('region', { name: 'Таблица сравнения' });
  const priceLabel = scroller.locator('.comparison-row-label').first();
  const originalLabel = (await priceLabel.boundingBox()).x;
  await scroller.focus();
  await edge.keyboard.press('ArrowRight');
  await edge.waitForFunction(() => document.querySelector('.comparison-scroll').scrollLeft > 0);
  const remove = edge.getByRole('button', { name: /Убрать из сравнения: Аккумулятор Acer запасной/ });
  await remove.scrollIntoViewIfNeeded();
  assert.ok(Math.abs((await priceLabel.boundingBox()).x - originalLabel) <= 1, 'sticky labels still identify the row after panning to the second product');
  assert.ok(await remove.evaluate(node => {
    const box = node.getBoundingClientRect();
    const card = node.closest('.comparison-product').getBoundingClientRect();
    const point = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    return box.height >= 44 && box.bottom <= card.bottom && point && node.contains(point);
  }), 'a comparison removal control is not cut off by its card');
  await remove.click();
  assert.equal(await edge.locator('.comparison-product').count(), 1);
  await comparisonHint.waitFor({ state: 'hidden' });
  assert.equal(await scroller.getAttribute('tabindex'), null, 'a fitting comparison neither shows a hint nor takes a scroll tab stop');
  const longBrand = 'LongBrandForCompatibilityTestingWithoutBreaks-Совместимость';
  sqlite.prepare("UPDATE brands SET name=? WHERE id='fixture_acer'").run(longBrand);
  await edge.goto(origin + '/products?brand=' + encodeURIComponent(longBrand));
  await ready(edge, '.listing-card');
  assert.ok(await edge.locator('.listing-title').evaluate(node => {
    const contents = document.createRange();
    contents.selectNodeContents(node);
    return [...contents.getClientRects()].every(box => box.right <= document.documentElement.clientWidth + 1);
  }), 'a long actual brand name cannot extend the title offscreen');
  await edges.close();
  sqlite.prepare("UPDATE brands SET name='Acer' WHERE id='fixture_acer'").run();

  for (const [width,height] of [[390,844],[1440,900]]) {
    const layout = await open({ width,height });
    await layout.addInitScript(() => localStorage.setItem('binote-compare-v1', JSON.stringify(['fixture_battery', 'fixture_legacy'])));
    const tab = await layout.newPage();
    await tab.goto(origin + '/compare');
    await ready(tab, '.comparison-product');
    const region = tab.getByRole('region', { name: 'Таблица сравнения' });
    const hint = tab.locator('.comparison-scroll-hint');
    if (width === 390) {
      await hint.waitFor();
      const lastCard = region.locator('.comparison-product').last();
      const readLabelX = async () => (await region.locator('.comparison-row-label').first().boundingBox()).x;
      const left = await readLabelX();
      await region.evaluate(node => node.scrollTo({ left: node.scrollWidth, behavior: 'instant' }));
      assert.ok(Math.abs((await readLabelX()) - left) <= 1);
      const goToProduct = lastCard.getByRole('button', { name: 'К товару' });
      await goToProduct.click();
      await tab.getByRole('heading', { name: 'Аккумулятор Acer запасной' }).waitFor();
    } else {
      assert.ok(await region.evaluate(node => node.scrollWidth <= node.clientWidth + 1));
      assert.equal(await hint.count(), 0, 'desktop fits two products and does not suggest unnecessary scrolling');
    }
    await layout.close();
  }

  const wideDesktop = await open({ width: 1920, height: 1080 }, token);
  const wideTab = await wideDesktop.newPage();
  wideTab.on('pageerror', error => errors.push(error.message));
  await wideTab.goto(origin);
  await wideTab.locator('.store-catalog-shortcut').click();
  await ready(wideTab, '.catalog-choices');
  await wideTab.goto(origin);
  await wideTab.locator('.home-reference-actions .home-reference-cart').click();
  await ready(wideTab, '.cart-screen');
  await wideTab.goto(origin);
  const searchInput = wideTab.getByRole('searchbox', { name: 'Поиск товаров' });
  await searchInput.fill('FIXTURE-102');
  await searchInput.press('Enter');
  await ready(wideTab, '.listing-variant-detail');
  assert.match(wideTab.url(), /\/search\?q=FIXTURE-102/);
  await wideTab.goto(origin);
  await searchInput.fill('FIXTURE-100-B');
  await wideTab.getByRole('button', { name: 'Найти' }).click();
  await ready(wideTab, '.search-hit .listing-stock');
  assert.match(wideTab.url(), /\/search\?q=FIXTURE-100-B/);
  await wideTab.goto(origin);
  const responsiveTile = wideTab.getByRole('button', { name: 'Аккумуляторы', exact: true });
  await responsiveTile.evaluate(node => { window.__originalResponsiveTile = node; node.focus(); });
  for (const width of [1501, 1920]) {
    await wideTab.setViewportSize({ width, height: 1080 });
    await wideTab.locator('.home-reference-actions').waitFor({ state: width >= 1900 ? 'visible' : 'hidden' });
    assert.ok(await responsiveTile.evaluate(node => node === window.__originalResponsiveTile && node === document.activeElement),
      'reordering the same categories across the breakpoint keeps the nodes and user focus');
  }
  await wideTab.goto(origin);
  await wideTab.locator('.store-catalog-shortcut').focus();
  await wideTab.setViewportSize({ width: 1899, height: 900 });
  await ready(wideTab, '.home-intro h1');
  const compactCatalog = wideTab.locator('.home-intro .store-button');
  assert.ok(await compactCatalog.evaluate(node => node === document.activeElement && scrollY === 0));
  await checkHeader(wideTab);
  assert.equal(await wideTab.locator('.category-card').first().getAttribute('aria-label'), 'Аккумуляторы');
  await wideTab.setViewportSize({ width: 1900, height: 900 });
  await wideTab.locator('.home-reference-actions').waitFor();
  assert.ok(await wideTab.locator('.store-catalog-shortcut').evaluate(node => node === document.activeElement));
  assert.equal(await wideTab.locator('.category-card').first().getAttribute('aria-label'), 'Материнские платы');
  await wideTab.getByRole('button', { name: 'Найти' }).focus();
  await wideTab.setViewportSize({ width: 1501, height: 900 });
  await ready(wideTab, '.home-intro h1');
  assert.ok(await searchInput.evaluate(node => node === document.activeElement && scrollY === 0));
  await wideTab.setViewportSize({ width: 2560, height: 1080 });
  await wideTab.locator('.home-reference-actions').waitFor();
  await checkHeader(wideTab);
  await checkWideHome(wideTab);
  await wideDesktop.close();

  const wideBadges = await open({ width: 1900, height: 1080 }, token);
  const wideBadgesTab = await wideBadges.newPage();
  await wideBadgesTab.route(api + '/cart', async route => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    const cart = await response.json();
    assert.ok(cart.items.length > 0);
    // Isolate the display of 99+; no stock, order or commercial state changes.
    await route.fulfill({ response, json: { ...cart, items: [{ ...cart.items[0], quantity: 105 }] } });
  });
  await wideBadgesTab.goto(origin);
  await wideBadgesTab.locator('.store-header .control-badge').getByText('99+', { exact: true }).waitFor();
  assert.equal(await wideBadgesTab.locator('.store-header .store-cart-button').getAttribute('aria-label'), 'Корзина, 105 шт.');
  for (const width of [1900, 1920]) {
    await wideBadgesTab.setViewportSize({ width, height: 1080 });
    assert.equal(await wideBadgesTab.locator('.store-account-button .control-label').innerText(), 'Аккаунт');
    await checkHeader(wideBadgesTab);
    const signIn = wideBadgesTab.getByRole('button', { name: 'Личный кабинет' });
    await signIn.click({ trial: true });
  }
  await wideBadges.close();

  for (const width of [1500, 1501, 1920]) {
    const browse = await open({ width, height: 1080 });
    await browse.addInitScript(() => localStorage.setItem('binote-favorites-v1', JSON.stringify(['fixture_battery', 'fixture_keyboard'])));
    const tab = await browse.newPage();
    tab.on('pageerror', error => errors.push(error.message));
    for (const [path, settled] of [
      ['/products?category=' + encodeURIComponent('Аккумуляторы') + '&brand=Acer', '.listing-stock'],
      ['/search?q=Lenovo', '.search-hit .listing-stock'],
      ['/search?q=FIXTURE-102', '.search-hit .listing-stock'],
      ['/favorites', '.saved-hit .listing-stock'],
    ]) {
      await tab.goto(origin + path, { waitUntil: 'domcontentloaded' });
      await ready(tab, settled);
      await tab.evaluate(() => document.fonts.ready);
      await checkVisibleCardDetails(tab);
      await tab.locator('.listing-controls button').last().click({ trial: true });
      await tab.locator('.listing-main').last().click({ trial: true });
    }
    await browse.close();
  }

  const images = await open({ width: 1440, height: 900 });
  const home = await images.newPage();
  let allowKeyboardImage;
  const keyboardDelay = new Promise(resolve => { allowKeyboardImage = resolve; });
  await home.route(url => decodeURIComponent(url.pathname).endsWith('Иллюстрация_ клавиатуры.png'), async route => {
    await keyboardDelay;
    await route.continue();
  });
  await home.goto(origin, { waitUntil: 'domcontentloaded' });
  const keyboard = home.getByRole('button', { name: 'Клавиатуры' });
  await keyboard.locator('.category-art-fallback').waitFor();
  assert.equal(await keyboard.locator('img').getAttribute('loading'), 'eager');
  allowKeyboardImage();
  await keyboard.locator('.category-art[data-ready=true]').waitFor();
  assert.ok(await keyboard.locator('img').evaluate(node => node.complete && node.naturalWidth > 0));
  const connector = home.getByRole('button', { name: 'Разъёмы питания' });
  assert.equal(await connector.locator('img').count(), 0);
  const [tileBox, cueBox] = await Promise.all([connector.boundingBox(), connector.locator('.category-cue').boundingBox()]);
  assert.ok(Math.abs(tileBox.x + tileBox.width / 2 - cueBox.x - cueBox.width / 2) <= 1, 'fallback glyph is centered in its tile');
  await images.close();

  const offline = await open({ width: 390, height: 844 });
  for (const [path, match, restored] of [
    ['/catalog', '/api/v1/catalog/categories', '.brand-list .store-button'],
    ['/product/test-acer-battery', '/api/v1/products/test-acer-battery', '.product-variant-select select'],
  ]) {
    const tab = await offline.newPage();
    let interrupted = false;
    await tab.route(url => url.pathname === match, route => {
      if (!interrupted) { interrupted = true; return route.abort(); }
      return route.continue();
    });
    await tab.goto(origin + path);
    const alert = tab.getByRole('alert');
    await alert.waitFor();
    assert.match(await alert.innerText(), /Не удалось связаться с магазином/);
    assert.doesNotMatch(await alert.innerText(), /Failed to fetch/i);
    await tab.getByRole('button', { name: 'Повторить', exact: true }).click();
    await ready(tab, restored);
    await tab.close();
  }
  await offline.close();

  const saved = await open({ width: 320, height: 568 }, token);
  await saved.addInitScript(() => localStorage.setItem('binote-favorites-v1', JSON.stringify(['fixture_battery'])));
  for (const path of ['/favorites', '/account?tab=favorites']) {
    const tab = await saved.newPage();
    let interrupted = false;
    await tab.route(url => url.pathname === '/api/v1/products', route => {
      if (!interrupted) { interrupted = true; return route.abort(); }
      return route.continue();
    });
    await tab.goto(origin + path);
    const error = tab.getByRole('alert');
    await error.waitFor();
    assert.match(await error.innerText(), /Не удалось загрузить избранное/);
    await tab.getByRole('button', { name: 'Повторить' }).click();
    const favorite = tab.locator('.saved-hit .listing-name');
    await favorite.waitFor();
    const box = await favorite.boundingBox();
    assert.ok(box.width > 100 && box.height > 10, 'a saved item must be readable after retry');
    await tab.close();
  }
  await saved.close();

  // An admin can give two variants the same title; preserve their unique SKUs and native keyboard selection.
  sqlite.prepare("UPDATE product_variants SET name=? WHERE product_id=?").run('Аккумулятор повышенной ёмкости для совместимой серии', 'fixture_battery');
  const duplicateContext = await open({ width: 320, height: 568 }, token);
  const duplicatePage = await duplicateContext.newPage();
  await duplicatePage.goto(origin + '/product/test-acer-battery');
  const duplicateSelect = duplicatePage.getByRole('combobox', { name: 'Вариант товара' });
  await duplicateSelect.waitFor();
  const duplicateOptions = await duplicateSelect.locator('option').allTextContents();
  assert.match(duplicateOptions[1], /FIXTURE-101$/);
  assert.match(duplicateOptions[2], /FIXTURE-102$/);
  await duplicateSelect.focus();
  await duplicatePage.keyboard.press('End');
  assert.equal(await duplicateSelect.inputValue(), 'fixture_variant_large');
  assert.match(await duplicatePage.locator('.variant-display').innerText(), /FIXTURE-102$/);
  await duplicateContext.close();
  for (const width of [320, 390, 1440]) {
    const cookies = await open({ width, height: width === 320 ? 568 : 844 }, null, true);
    const tab = await cookies.newPage();
    await tab.goto(origin);
    const dialog = tab.getByRole('dialog');
    await dialog.waitFor();
    const privacy = dialog.getByRole('link');
    const necessary = dialog.getByRole('button', { name: 'Только необходимые' });
    const allow = dialog.getByRole('button', { name: 'Принять все' });
    const denyBox = await checkStoreControl(necessary);
    const allowBox = await checkStoreControl(allow);
    assert.equal(denyBox.tone, 'secondary');
    assert.equal(allowBox.tone, 'primary');
    await privacy.focus();
    await tab.keyboard.press('Tab');
    await tab.keyboard.press('Shift+Tab');
    const focused = await privacy.evaluate(node => {
      const style = getComputedStyle(node);
      const box = node.getBoundingClientRect();
      return { active: document.activeElement === node, bottom: box.bottom, size: parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset) };
    });
    assert.equal(focused.active, true);
    assert.ok(denyBox.top - focused.bottom - focused.size >= 6, 'privacy link focus outline must not touch choice buttons');
    // The last dialog control can wrap to the first or briefly through the browser chrome, but never to the inert page.
    await allow.focus();
    await tab.keyboard.press('Tab');
    assert.ok(await dialog.evaluate(node => node.contains(document.activeElement) || document.activeElement === document.body));
    if (width === 320) await tab.keyboard.press('Escape');
    else await allow.click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal(await tab.evaluate(() => localStorage.getItem('binote-cookie-choice')), width === 320 ? 'necessary' : 'all');
    await tab.reload();
    assert.equal(await dialog.isVisible(), false);
    await cookies.close();
  }
  assert.equal(paymentAttempts, 0, 'the fixture must never create a provider payment');
  assert.deepEqual(errors, []);
  const redirects = await readFile(new URL('../public/_redirects',import.meta.url), 'utf8');
  assert.match(redirects,/^\/product\/\* \/ 200$/m);
  assert.match(redirects,/^\/account\/orders\/\* \/ 200$/m);
  await assert.rejects(readFile(new URL('../public/404.html',import.meta.url)), {code:'ENOENT'});
  const vercel = JSON.parse(await readFile(new URL('../vercel.json',import.meta.url),'utf8'));
  assert.ok(vercel.rewrites.some(item => item.source === '/account/orders/:id' && item.destination === '/'));
  console.log(`Chromium: main commerce flows, control geometry/keyboard/cookie checks, direct links and ${routes.length} screens × ${viewportCases.length} viewports passed`);
} finally {
  await browser?.close();
  await storefront?.close();
  await new Promise(resolve => apiServer.close(resolve));
  await rm(temp, { recursive: true, force: true });
}
