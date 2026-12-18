import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { env, sqlite, startFixtureServer, fixtureHostedCheckout } from '../backend/tests/helpers/store-fixture.mjs';
import { checkProfileDraft } from './check-profile-draft.mjs';
import { checkComparison } from './check-comparison.mjs';

const temp = await mkdtemp(join(tmpdir(), 'binote-store-test-'));
// Only one SKU supplies structured capacity; the other must not inherit the base model's capacity.
sqlite.prepare('UPDATE product_variants SET attributes_json=? WHERE id=?')
  .run(JSON.stringify({ 'Емкость аккумулятора': { value: 5200, unit: 'mAh' } }), 'fixture_variant_large');
const apiServer = await startFixtureServer();
const api = `http://127.0.0.1:${apiServer.address().port}/api/v1`;
let storefront, browser, paymentAttempts = 0;
const viewportCases = [[320,568], [390,844], [568,320], [667,375], [768,1024], [850,800], [851,800], [1024,768], [1280,900], [1440,900], [1900,800], [1920,1080], [2560,1440]];
const desktopBrowseLayout = width => width >= 1200;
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
    const textLineTops = new Set();
    if (labelShown) {
      const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT, {
        acceptNode: node => node.parentElement.closest('svg') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
      });
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        text.selectNodeContents(node);
        for (const rect of text.getClientRects()) if (rect.height > 0) textLineTops.add(rect.top);
      }
    }
    const style = getComputedStyle(node);
    return {
      width: visual.width, height: visual.height, top: visual.top, right: visual.right, left: visual.left,
      centerX: group.x + group.width / 2 - (visual.x + visual.width / 2),
      centerY: group.y + group.height / 2 - (visual.y + visual.height / 2),
      font: style.fontSize, tracking: style.letterSpacing === 'normal' ? 0 : parseFloat(style.letterSpacing), tone: node.dataset.tone,
      lineCount: textLineTops.size,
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

// There is no separate laptop artboard. Compare against proportional geometry
// from the 1920 reference, with actual header height and dynamic catalogue data.
async function checkLaptopBrowse(page, path, width) {
  if (!desktopBrowseLayout(width)) return;
  if (path === '/catalog') {
    const sidebar = page.getByRole('navigation', { name: 'Категории каталога' });
    const initial = await sidebar.locator('[aria-pressed=true]').innerText();
    await sidebar.getByRole('button', { name: 'Материнские платы', exact: true }).click();
    const empty = page.getByRole('heading', { name: 'В этой категории пока нет товаров' });
    await empty.waitFor();
    assert.ok((await empty.boundingBox()).width > 44 && await empty.evaluate(n => getComputedStyle(n).clipPath === 'none'),
      'only the redundant brand heading may be hidden, not the actual empty/loading/error message');
    await sidebar.getByRole('button', { name: initial, exact: true }).click();
  }
  if (width >= 1680) return;
  const scale = width / 1920;
  const near = (actual, source, label) => assert.ok(Math.abs(actual - scale * source) < 1.5,
    `${width}px ${path}: ${label} ${actual} (expected ${scale * source})`);
  if (path === '/catalog') {
    const categories = await page.locator('.catalog-choices').boundingBox();
    const active = await page.locator('.catalog-sidebar [aria-pressed=true]').boundingBox();
    near(categories.x + categories.width, 475, 'category divider');
    near(active.height, 72, 'selected category row');
    assert.ok(await page.locator('.figma-catalog-sort').isVisible());
  } else if (path === '/products' || path === '/search?q=FIXTURE-100-B') {
    const grid = page.locator('.listing-grid');
    assert.equal(await grid.evaluate(n => getComputedStyle(n).gridTemplateColumns.split(' ').length), 5);
    const image = await grid.locator('.listing-image').first().boundingBox();
    near(image.x, 30, 'first image left'); near(image.width, 350, 'card width'); near(image.height, 201, 'image height');
    assert.ok(await page.locator('main > section > .figma-actions').isVisible());
  } else if (path.startsWith('/product/')) {
    const image = await page.locator('.detail-image').boundingBox();
    const heading = await page.locator('.detail-content h1').boundingBox();
    near(image.x, 30, 'gallery left'); near(image.width, 806, 'photo width'); near(image.height, 806, 'photo height');
    near(heading.x, 926, 'product title rail');
    assert.equal(await page.locator('.purchase-button:visible').count(), 1);
  } else if (path === '/search?q=ZZZ-no-match') {
    const art = page.locator('.figma-search-empty img');
    await art.evaluate(img => img.decode());
    near((await art.boundingBox()).width, 1143, 'original empty-search illustration');
  }
}

async function checkProductControls(page) {
  const select = page.locator('.product-variant-select select');
  const wide = desktopBrowseLayout(page.viewportSize().width);
  const actions = page.locator('.detail-bottom:visible, .figma-detail-footer:visible');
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
    const shown = await page.locator('.variant-display > span:not(.btn-motion-chevron)').evaluate(node => {
      const text = document.createRange();
      text.selectNodeContents(node);
      const { left, right } = node.getBoundingClientRect();
      return { label: node.textContent, fits: [...text.getClientRects()].every(rect => rect.left >= left - 1 && rect.right <= right + 1) };
    });
    assert.ok(shown.fits, 'selected variant must fit entirely in the closed control');
    assert.equal(shown.label, await select.locator('option:checked').textContent());
    const shownSpecs = await page.locator('.detail-content > .spec-list').innerText();
    assert.match(shownSpecs, /Выходное напряжение \(базовая модель\)\s+15\.4 V/, 'base-only voltage is visible and explicitly labeled');
    if (sku === 'fixture_variant_large') {
      assert.match(shownSpecs, /FIXTURE-102/);
      assert.match(shownSpecs, /5200 mAh/);
      assert.doesNotMatch(shownSpecs, /4000 mAh/, 'structured SKU capacity overrides the base counterpart');
    } else {
      assert.match(shownSpecs, /FIXTURE-101/);
      assert.match(shownSpecs, /Ёмкость аккумулятора \(базовая модель\)\s+4000 mAh/, 'missing SKU capacity is not inferred from the model');
    }
    await purchase.click({ trial: true });
  }
  assert.ok(stock.every(text => /^В наличии: [1-9]\d* шт\.$/.test(text)));
  assert.notEqual(stock[0], stock[1], 'availability must follow the selected SKU');
  const primary = await checkStoreControl(purchase);
  assert.equal(primary.tone, 'primary');
  if (wide) {
    assert.equal(await purchase.innerText(), 'Добавить в корзину');
    const brandButton = actions.getByRole('button', { name: 'Товары бренда Acer' });
    assert.equal(await brandButton.locator('.control-label').evaluate(node => {
      const label = document.createRange();
      label.selectNodeContents(node);
      return new Set([...label.getClientRects()].filter(rect => rect.width > 0).map(rect => rect.top)).size;
    }), 1, 'the archive brand link fits its standard-width label');
  }
  if (page.viewportSize().width <= 620) {
    const area = await page.locator('.detail-actions').boundingBox();
    assert.ok(Math.abs(primary.width - area.width) < 1, 'phone purchase action takes its own complete row');
  }
  const inCartAction = (wide ? page.locator('.product-configuration') : actions).getByRole('button', { name: /^Открыть корзину/ });
  assert.equal(await inCartAction.count(), 0, 'quantity in a different SKU must not be attributed to the selected SKU');
  if (!await page.locator('.store-cart-button').isVisible()) assert.equal(await page.locator('.store-menu-button').getAttribute('aria-description'), 'Корзина, 1 шт.');
  else assert.ok(await page.getByRole('button', { name: 'Корзина, 1 шт.' }).isVisible(), 'compact header continues to show all cart items');
  await select.selectOption('fixture_variant_small');
  assert.match(await inCartAction.innerText(), /В корзине: 1 шт\./);
  const inCart = await checkStoreControl(inCartAction);
  const navigation = wide ? actions : page.locator('.detail-navigation');
  const catalog = await checkStoreControl(navigation.getByRole('button', { name: wide ? 'Открыть каталог' : 'Каталог', exact: true }));
  if (wide) assert.ok(catalog.right <= inCart.left, 'desktop navigation leaves the sale controls unobscured');
  else assert.ok(catalog.top < inCart.top, 'compact navigation is before the shopping decision');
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
        rect.top >= bounds.top - 1 && rect.bottom <= bounds.bottom + 1 &&
        (rect.bottom <= controls.top + 1 || rect.top >= controls.bottom - 1 || rect.right <= controls.left + 1 || rect.left >= controls.right - 1)) };
    });
  }));
  assert.ok(details.length > 0 && details.every(card => card.length >= 2 && card.every(detail => detail.fullyVisible)),
    `${page.viewportSize().width}px ${new URL(page.url()).pathname}: ${JSON.stringify(details)}`);
}

async function checkCartActions(page, width) {
  const [catalog, clear] = await Promise.all((await page.locator('.cart-bottom button:visible').all()).map(button => checkStoreControl(button)));
  assert.equal(catalog.top, clear.top, `${width}px: cart action top edges`);
  assert.equal(catalog.height, clear.height, `${width}px: cart action heights`);
  assert.equal(catalog.font, clear.font, `${width}px: cart action text sizes`);
  assert.ok(catalog.right <= clear.left, 'cart controls must not overlap');
  assert.equal(clear.tone, 'danger');
  if (width >= 1200) {
    assert.equal(catalog.tone, 'primary');
    assert.equal(catalog.background, 'rgb(3, 117, 255)');
    const designUnit = width < 1680 ? width / 1920 : 1;
    assert.ok(Math.abs(catalog.height - 84 * designUnit) < .05, 'the catalog action stays on the scaled single-line rail');
  } else if (width <= 620) {
    assert.equal(catalog.background, 'rgb(3, 117, 255)', 'phone uses the original blue catalog pill');
    assert.equal(clear.background, 'rgb(255, 204, 204)', 'phone retains the original pale-red danger treatment');
  } else {
    assert.equal(catalog.tone, 'quiet');
    assert.equal(catalog.background, clear.background, 'compact secondary actions read as a single quiet pair');
  }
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
  const layouts = await page.locator('.category-more .category-card').evaluateAll(rows => rows.map(row => {
    const title = row.querySelector('.category-title');
    const cue = row.querySelector('.category-cue svg').getBoundingClientRect();
    const bounds = row.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(title);
    return { icon: cue.width >= 20 && cue.height >= 20 && cue.left >= bounds.left,
      title: [...range.getClientRects()].every(box => box.left > cue.right && box.right <= bounds.right && box.bottom <= bounds.bottom),
      label: title.textContent, height: bounds.height };
  }));
  assert.equal(layouts.length, 3, 'all unillustrated categories remain visible in the compact list');
  assert.ok(layouts.every(row => row.icon && row.title && row.height >= 44), JSON.stringify(layouts));
  const canonical = 'Дополнительные аксессуары для рабочих станций';
  assert.ok(layouts.some(row => row.label === canonical), 'there is space for the canonical category name at phone sizes');
}

async function checkHeader(page) {
  const width = page.viewportSize().width;
  const search = await page.locator('.store-search').evaluate(form => {
    const button = form.querySelector('button').getBoundingClientRect();
    const field = form.querySelector('input');
    const input = field.getBoundingClientRect();
    const padding = parseFloat(getComputedStyle(field).paddingInlineStart);
    const bounds = form.getBoundingClientRect();
    return { inputRight: input.right, inputTextStart: input.left + padding, left: bounds.left, submitLeft: button.left, submitRight: button.right, submitWidth: button.width,
      submitHeight: button.height, width: bounds.width, right: bounds.right, height: bounds.height,
      rows: getComputedStyle(form.closest('header')).gridTemplateRows.split(' ').length };
  });
  assert.equal(search.rows, width > 620 ? 1 : 2);
  assert.ok(search.height >= 46 && search.width >= 145 && search.submitWidth >= 44 && search.submitHeight >= 44);
  const wide = width >= 1200;
  assert.ok(wide || width <= 620 ? search.submitLeft >= search.left && search.submitRight <= search.inputTextStart :
    search.submitLeft >= search.inputRight - 1 && search.submitRight <= search.right + 1, 'the search button does not cover the editable text');
  const headerBar = page.locator('.store-header');
  const controls = headerBar.locator('.store-header-tools .store-button:visible');
  assert.equal(await controls.count(), wide ? 5 : 2);
  for (const control of await controls.all()) {
    await checkStoreControl(control);
    const fits = await control.evaluate(node => {
      const bounds = node.getBoundingClientRect();
      return [...node.querySelectorAll('.control-icon, .control-label, .control-badge')]
        .flatMap(piece => piece.getClientRects().length ? [piece.getBoundingClientRect()] : [])
        .every(box => box.left >= bounds.left + 3 && box.right <= bounds.right - 3 && box.top >= bounds.top + 3 && box.bottom <= bounds.bottom - 3);
    });
    assert.ok(fits, `${width}px: account/cart icon, label and count fit the control`);
  }
  const [wordmark, heading] = await Promise.all([headerBar.locator('.wordmark').boundingBox(), page.locator(wide || width <= 620 ? '.figma-home-shelf .category-card' : '.home-intro h1').first().boundingBox()]);
  assert.ok(Math.abs(wordmark.x - heading.x) <= 1, 'wordmark and homepage content share a rail');
  if (width === 1920) {
    assert.equal(search.height, 76);
    assert.ok(Math.abs(search.left - 290) <= 1 && Math.abs(search.width - 699) <= 1, 'desktop search uses the supplied design rail');
    const glass = await headerBar.locator('.store-search-submit .app-icon > svg').boundingBox();
    assert.deepEqual([glass.x, glass.y, glass.width, glass.height], [309.5, 33.5, 33, 33],
      'the original search vector is centered at its native size, independently of the 52px hit area');
    assert.deepEqual(await headerBar.getByRole('button', { name: 'Открыть меню' }).locator('.control-icon').evaluate(node => {
      const pseudo = getComputedStyle(node, '::after');
      return [pseudo.width, pseudo.height, pseudo.maskImage.includes('/assets/icons/settings.svg')];
    }), ['44px', '44px', true]);
  }
}

async function checkHomeFlow(page) {
  const categories = page.locator('.home-screen .category-card');
  const names = await categories.evaluateAll(items => items.map(item => item.getAttribute('aria-label')));
  assert.equal(names.length, 11);
  assert.equal(new Set(names).size, 11);
  assert.equal(await page.locator('.category-grid img').count(), 8, 'keep the eight original category illustrations');
  const wide = page.viewportSize().width >= 1200;
  assert.equal(await page.locator('.home-screen').getByRole('button', { name: /^Корзина/ }).count(), 1);
  const anchor = page.locator('.figma-home-actions');
  assert.equal(await anchor.evaluate(node => getComputedStyle(node).position), 'fixed', 'home actions stay anchored to the viewport');
  if (page.viewportSize().width <= 620) {
    const dock = await anchor.evaluate(node => Array.from(node.querySelectorAll('button'), button => {
      const box = button.getBoundingClientRect();
      const label = button.querySelector('.control-label');
      const text = document.createRange();
      text.selectNodeContents(label);
      const fullText = Array.from(text.getClientRects()).every(rect => rect.left >= box.left + 4 && rect.right <= box.right - 4);
      return { bottom: box.bottom, height: box.height, fullText };
    }));
    assert.equal(dock[0].bottom, dock[1].bottom);
    assert.ok(dock.every(button => button.height >= 44 && button.fullText), JSON.stringify(dock));
    assert.deepEqual(await page.locator('.figma-home-shelf .category-card').first().evaluate(node => {
      const computed = getComputedStyle(node);
      return [computed.backgroundColor, computed.fontFamily.includes('Mabry Pro')];
    }), ['rgb(235, 234, 234)', true], 'phone shelf uses the archived neutral surface and brand font');
  }
  if (wide) {
    assert.deepEqual(names.slice(0, 8), ['Материнские платы', 'Клавиатуры', 'Вентиляторы и кулеры', 'Шлейфы', 'Корпусные детали', 'Блоки питания', 'Экраны и матрицы', 'Аккумуляторы']);
    if (page.viewportSize().width === 1920) {
      const art = page.locator(".category-card[data-artwork='cooling'] .category-art[data-ready='true']");
      await art.waitFor();
      const cover = await art.evaluate(node => {
        const tile = node.closest('button').getBoundingClientRect();
        const image = node.getBoundingClientRect(), patch = getComputedStyle(node, '::after');
        return [image.x - tile.x + parseFloat(patch.left), image.y - tile.y + parseFloat(patch.top),
          parseFloat(patch.width), parseFloat(patch.height)].map(Math.round);
      });
      assert.deepEqual(cover, [51, 64, 92, 99], 'the cooling title backing belongs to its illustration, not to the hit target');
    }
  }
  return names;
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

async function runChecks() {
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
  if (process.argv.includes('--comparison')) return checkComparison({ open, origin, sqlite });
  await checkProfileDraft({ open, origin, api, sqlite });
  if (process.argv.includes('--profile-draft')) return;
  await checkComparison({ open, origin, sqlite });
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
  assert.match(await page.locator('.detail-content > .spec-list').innerText(), /4000 mAh/);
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
  const accountNav = page.getByRole('navigation', { name: 'Разделы личного кабинета' });
  const overviewTab = accountNav.getByRole('button', { name: 'Обзор', exact: true });
  const profileTab = accountNav.getByRole('button', { name: 'Личные данные', exact: true });
  await profileTab.click();
  await page.waitForURL(/\/account\?tab=profile$/);
  await page.goBack();
  await page.waitForURL(origin + '/account?tab=overview');
  await overviewTab.and(accountNav.locator('[aria-current=page]')).waitFor();
  await page.goForward();
  await page.waitForURL(/\/account\?tab=profile$/);
  await profileTab.and(accountNav.locator('[aria-current=page]')).waitFor();
  await page.goto(origin + '/product/test-acer-battery');
  await ready(page, '.product-variant-select select');
  await page.locator('.product-variant-select select').selectOption('fixture_variant_small');
  await page.getByRole('button', { name: 'Добавить в корзину' }).click();
  await page.getByRole('button', { name: 'Открыть корзину · 1 шт.' }).click();
  await page.getByRole('button', { name: 'Увеличить количество: FIXTURE-101' }).click();
  await page.locator('.cart-quantity output').filter({ hasText: '2' }).waitFor();
  await page.getByRole('button', { name: 'Очистить корзину', exact: true }).click();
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
  const price = sqlite.prepare("UPDATE product_variants SET price_kopecks=? WHERE id='fixture_variant_small'");
  for (const [width, height] of [[320,568], [390,844], [768,1024], [1440,900], [1920,1080]]) {
    price.run(599000);
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/checkout');
    await checkout.click({ trial: true });
    await phone.fill('8 (900) 111-22-33');
    await page.getByLabel('Комментарий к заказу').fill('Тестовый комментарий');
    let releaseQuote;
    const quoteGate = new Promise(resolve => { releaseQuote = resolve; });
    const delayNextQuote = async route => { await quoteGate; return route.continue(); };
    if (width === 320) await page.route(api + '/checkout/quote', delayNextQuote);
    const review = page.getByRole('region', { name: 'Цена заказа изменилась' });
    const confirm = page.getByRole('button', { name: 'Подтвердить цену' });
    try {
      price.run(919000);
      await checkout.click();
      await review.waitFor();
      if (width === 320) {
        assert.match(await review.innerText(), /Уточняется/);
        assert.equal(await confirm.isDisabled(), true);
        assert.equal(await review.evaluate(node => document.activeElement === node), false);
      }
    } finally {
      releaseQuote();
    }
    await page.waitForFunction(() => document.activeElement?.classList.contains('checkout-price-review'));
    if (width === 320) await page.unroute(api + '/checkout/quote', delayNextQuote);
    assert.deepEqual((await review.locator('dd').allTextContents()).map(text => text.replace(/\D/g, '')), ['5990', '9190']);
    assert.equal(await review.locator('[role="alert"], [role="status"], [aria-live]').count(), 0);
    const summary = await review.getAttribute('aria-describedby');
    assert.match(summary, /checkout-price-review-totals/);
    assert.equal(await checkout.count(), 0, 'a new amount requires a new explicit confirmation');
    assert.equal(sqlite.prepare('SELECT count(*) n FROM orders').get().n, 0);
    assert.equal(sqlite.prepare("SELECT quantity_reserved FROM variant_inventory WHERE variant_id='fixture_variant_small'").get().quantity_reserved, 0);
    await page.keyboard.press('Tab');
    assert.equal(await page.getByRole('button', { name: 'В корзину', exact: true }).evaluate(node => document.activeElement === node), true);
    await page.keyboard.press('Tab');
    assert.ok(await confirm.evaluate(node => document.activeElement === node && !node.disabled));
  }
  await page.setViewportSize({ width:390, height:844 });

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
  await ready(page, '.order-receipt .order-detail-status');
  const receipt = page.locator('.order-receipt');
  const receiptTitle = receipt.getByRole('heading', { name: 'Заказ создан' });
  assert.ok(await receiptTitle.evaluate(node => node === document.activeElement), 'fresh receipt focuses the creation heading');
  assert.equal(await page.locator('.store-header, .binote-account-dock').count(), 0, 'fresh receipt is standalone');
  assert.match(await receipt.locator('.receipt-status').innerText(), /Не оплачен/);
  const receiptArtwork = receipt.locator('img.order-receipt-symbol');
  assert.equal(await receiptArtwork.getAttribute('alt'), '', 'receipt artwork is purely decorative');
  await receiptArtwork.evaluate(async image => {
    await image.decode();
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('receipt artwork did not decode');
  });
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
  for (const [width, height] of [[320,568], [390,844], [1363,936], [1440,900], [1920,1080]]) {
    await page.setViewportSize({ width, height });
    const goToOrder = receipt.getByRole('button', { name: 'Где мой заказ?' });
    const done = receipt.getByRole('button', { name: 'Готово' });
    const [paymentBox, detailsBox, doneBox] = await Promise.all([pay, goToOrder, done].map(control => checkStoreControl(control)));
    assert.ok([paymentBox, detailsBox, doneBox].every(box => box.left >= 0 && box.right <= width && box.top + box.height <= height));
    const heading = receipt.getByRole('heading', { name: width >= 1200 ? 'Заказ успешно оформлен' : 'Заказ создан', exact: true });
    assert.ok(await heading.evaluate(node => node === document.activeElement), 'resizing does not lose the same confirmation heading or its focus');
    assert.equal(new URL(page.url()).pathname, orderPath);
    if (width >= 1200 && width < 1680) {
      const railY = height - (30 + 84) * width / 1920;
      assert.ok([paymentBox, detailsBox, doneBox].every(box => Math.abs(box.top - railY) < .1), 'receipt actions share the proportional bottom rail');
    }
    if (width === 1920) {
      assert.deepEqual([paymentBox.top, detailsBox.top, doneBox.top, doneBox.height], [966, 966, 966, 84]);
      assert.deepEqual((await heading.innerText()).split('\n').map(line => line.trim()).filter(Boolean), ['Заказ успешно', 'оформлен']);
    }
    await goToOrder.click({ trial: true });
  }
  await page.setViewportSize({ width:390, height:844 });
  await receipt.getByRole('button', { name: 'Где мой заказ?' }).press('Enter');
  await ready(page, '.binote-order-screen .order-detail-status');
  assert.equal(await receipt.count(), 0);
  assert.equal(new URL(page.url()).pathname, orderPath, 'from receipt to tracking, the durable order URL remains canonical');
  assert.equal(await page.getByRole('heading', { name: 'Отслеживание заказа' }).evaluate(node => node === document.activeElement), true);
  assert.equal(await pay.count(), 1, 'tracking and the receipt never expose duplicate payment actions');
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
  for (const [width, height] of [[320,568], [1363,936], [1440,900], [1920,1080]]) {
    await page.setViewportSize({ width, height });
    await page.goto(origin + '/cart');
    const empty = page.locator('.figma-cart-empty');
    await empty.getByRole('heading', { name: 'Корзина пуста' }).waitFor();
    const catalog = empty.getByRole('button', { name: 'Открыть каталог' });
    assert.equal(await catalog.count(), 1, 'the empty signed-in basket shows one catalog path');
    if (width >= 1200) {
      assert.equal(await empty.locator('h1').innerText(), 'Упс, тут пусто');
      const art = await empty.locator('img').boundingBox();
      const header = await page.locator('.store-header').boundingBox();
      assert.ok(Math.abs(art.x - 955 * width / 1920) < .1 && Math.abs(art.width - 982 * width / 1920) < .1, 'empty cart uses the source artwork size and horizontal anchor');
      assert.ok(Math.abs(art.y - header.y - header.height) < .1, 'empty cart artwork begins at the header edge');
      const action = await checkStoreControl(catalog);
      assert.ok(action.left < width * .02 && action.top > height * .8, 'catalog action remains at the bottom-left of the frame');
      if (width === 1920) assert.deepEqual([Math.round(art.x), Math.round(art.y), Math.round(art.width)], [955, 100, 982]);
    }
    await catalog.click();
    await ready(page, '.catalog-choices');
  }
  await page.setViewportSize({ width:390, height:844 });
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
  assert.match(await exactHit.locator('.listing-variant-status').innerText(), /Проверяем цену/);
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
  await selectedSku.selectOption('fixture_variant_large');
  await skuPage.waitForURL(/\?sku=FIXTURE-102$/);
  await skuPage.reload();
  await skuPage.waitForFunction(() => document.querySelector('.product-variant-select select')?.value === 'fixture_variant_large');
  assert.match(await skuPage.locator('.detail-price').innerText(), /7\s*590/);
  await selectedSku.selectOption('');
  await skuPage.waitForURL(url => !url.searchParams.has('sku'));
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
      await checkLaptopBrowse(tab, path, width);
      if (path.startsWith('/product/')) await checkProductControls(tab);
      if (path === '/search?q=ZZZ-no-match') {
        const catalog = tab.locator('main').getByRole('button', { name: /Каталог/i });
        assert.equal(await catalog.count(), 1);
        await catalog.click({ trial: true });
      }
      if (path === '/cart') {
        await checkCartActions(tab, width);
        if (width === 1920) {
          const summary = tab.locator('.cart-summary');
          const count = await summary.locator('.summary-head span').evaluate(node => parseFloat(getComputedStyle(node).fontSize));
          assert.ok(count >= 27);
          await summary.getByText('Бесплатно', { exact: true }).waitFor();
          assert.match(await summary.locator('.figma-cart-amounts').innerText(), /Товары \(1\)[\s\S]*5\s*990/);
          assert.doesNotMatch(await summary.innerText(), /Скидка|кг/);
          const total = await summary.locator('.summary-total').boundingBox();
          assert.ok(total.y >= 345 && total.y <= 385, `desktop total should begin near the design rail: ${total.y}`);
        }
      }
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
        if (width >= 1200 && width < 1680) {
          assert.equal(button.tracking, 0, 'laptop Figma labels use the font’s natural spacing');
        } else {
          assert.ok(button.tracking < 0, 'compact labels should not have extra tracking');
        }
        if (path === '/login/password') await checkStoreControl(tab.locator('.account-auth-footer .store-button'));
      }
      if (path === '/account?tab=orders') {
        const selected = tab.locator('.account-tab[aria-current=page]');
        // The baseline color is for the resting tab, not a cursor left from another route.
        await tab.mouse.move(0, 0);
        await selected.evaluate(async node => {
          getComputedStyle(node).backgroundColor;
          await Promise.allSettled(node.getAnimations().map(animation => animation.finished));
        });
        assert.equal((await checkStoreControl(selected, { centered: width <= 850 })).background, width >= 1200 ? 'rgb(3, 117, 255)' : 'rgb(0, 105, 229)');
        assert.equal((await checkStoreControl(tab.getByRole('button', { name: 'Выйти из аккаунта' }), { centered: width <= 850 })).tone, 'quiet');
        for (const button of await tab.locator('.account-tab').all()) await checkStoreControl(button, { centered: width <= 850, oneLine: width > 540 });
        if (width <= 390) {
          assert.equal(await tab.locator('.binote-account-nav').evaluate(node => getComputedStyle(node).gridTemplateColumns.split(' ').length), width <= 355 ? 2 : 3);
          const card = tab.locator('.customer-order-card').first();
          const reference = card.locator('.customer-order-reference');
          const [identity, total] = await Promise.all([reference.boundingBox(), card.locator('.customer-order-price').boundingBox()]);
          assert.ok(identity.y + identity.height <= total.y, 'the whole first row is available to the order reference');
          assert.match(await reference.locator('time').getAttribute('datetime'), /^\d{4}-\d{2}-\d{2}T/);
          assert.equal(await reference.locator('time').evaluate(node => getComputedStyle(node).color), 'rgb(85, 85, 85)');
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
        assert.equal(await tab.locator('.warranty-page .info-page-actions').count(), 0, 'no shopping dock obscures the return policy');
        const call = desktopBrowseLayout(width) ? tab.getByRole('link', { name: '+7 (925) 185-96-12', exact: true }) : help.getByRole('link', { name: 'Позвонить в магазин' });
        const email = desktopBrowseLayout(width) ? tab.getByRole('link', { name: 'binote.ru@yandex.ru', exact: true }) : help.getByRole('link', { name: 'Написать в магазин' });
        assert.equal(await call.getAttribute('href'), 'tel:+79251859612');
        assert.equal(await email.getAttribute('href'), 'mailto:binote.ru@yandex.ru');
        if (desktopBrowseLayout(width)) {
          assert.equal(await help.getByRole('link').count(), 0, 'desktop uses the actual contact links rather than a second pair');
          await call.click({ trial: true });
          await email.click({ trial: true });
        } else assert.ok((await call.boundingBox()).height >= 44 && (await email.boundingBox()).height >= 44);
        if (width <= 680) assert.ok((await help.boundingBox()).y < (await tab.locator('.warranty-main').boundingBox()).y, 'mobile returns show the original steps and actions before long text');
      }
      if (path === '/products') {
        const target = tab.locator('.listing-controls button').first();
        await checkStoreControl(target);
        const [art, strip] = await Promise.all([tab.locator('.listing-image').first().boundingBox(), tab.locator('.listing-controls').first().boundingBox()]);
        assert.ok(strip.y >= art.y + art.height, 'product-card actions must not cover the photograph');
        if (desktopBrowseLayout(width) && await tab.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches)) {
          await tab.mouse.move(1, 1);
          assert.equal(await target.locator('..').evaluate(node => getComputedStyle(node).opacity), '0');
        }
        await checkKeyboardFocus(tab, target);
        assert.equal(await target.locator('..').evaluate(node => getComputedStyle(node).opacity), '1', 'focused card actions remain clearly visible');
        const initial = await controlBox(target);
        await target.hover();
        const hover = await controlBox(target);
        assert.deepEqual([hover.left, hover.top, hover.width, hover.height], [initial.left, initial.top, initial.width, initial.height], 'pointer/focus styling cannot move the button');
        await target.click();
        assert.equal(await target.getAttribute('aria-pressed'), 'true');
        await target.click();
        assert.equal(await target.getAttribute('aria-pressed'), 'false');
        const filter = tab.getByRole('button', { name: 'Фильтры', exact: true });
        const filterBox = await checkStoreControl(filter);
        const count = await tab.locator('.listing-toolbar p').boundingBox();
        if (desktopBrowseLayout(width)) {
          assert.ok(!count || count.width <= 1, 'the wide dock keeps the count out of the filter rail');
          const expected = width >= 1680 ? 84 : 84 * width / 1920;
          assert.ok(Math.abs(filterBox.height - expected) < 1, 'desktop filter uses the proportional Figma action height');
        } else assert.ok(count.x + count.width <= filterBox.left && filterBox.top <= count.y && count.y < filterBox.top + filterBox.height,
          'compact product count and filter share a single reachable line');
        assert.equal(await filter.getAttribute('aria-expanded'), 'false');
        await filter.focus();
        await tab.keyboard.press('Enter');
        assert.equal(await filter.getAttribute('aria-expanded'), 'true');
        const filterSort = tab.locator('#listing-filters select');
        await filterSort.evaluate(node => new Promise(resolve => requestAnimationFrame(() => resolve(document.activeElement === node)))).then(focused => assert.ok(focused, 'opening filters focuses their first field'));
        await tab.getByRole('button', { name: 'Применить', exact: true }).click();
        assert.equal(await filter.getAttribute('aria-expanded'), 'false');
        assert.ok(await filter.evaluate(node => node === document.activeElement), 'closing filters returns focus');
      }
      if (path === '/') {
        await checkHeader(tab);
        await checkFallbackTiles(tab);
        await checkHomeFlow(tab);
        if (width <= 360) {
          const battery = tab.getByRole('button', { name: 'Аккумуляторы', exact: true }).locator('.category-title');
          assert.ok(await battery.evaluate(node => {
            const text = document.createRange();
            text.selectNodeContents(node);
            const boxes = [...text.getClientRects()];
            return boxes.length === 1 && boxes[0].right <= node.getBoundingClientRect().right + 1;
          }), 'the battery category label is whole at 320px');
        }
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
    await tab.getByRole('button', { name: 'Принять нужные' }).click();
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
  assert.equal(await active.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(233, 233, 233)');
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
    const child = frame.querySelector('img,.product-photo-missing').getBoundingClientRect();
    return child.left >= parent.left && child.right <= parent.right && child.top >= parent.top && child.bottom <= parent.bottom;
  }), 'comparison thumbnails fit their own frame');
  const comparisonHint = edge.locator('.comparison-scroll-hint');
  await comparisonHint.waitFor();
  const scroller = edge.getByRole('region', { name: 'Таблица сравнения' });
  const priceLabel = scroller.getByRole('rowheader', { name: 'Цена', exact: true });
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

  const longComparisonTitle = 'Аккумулятор Acer для защищённого промышленного ноутбука с усиленным креплением, удлинённым разъёмом и дополнительным кожухом для рабочих станций';
  const comparisonFixtureName = sqlite.prepare("UPDATE products SET name=? WHERE id='fixture_legacy'");
  comparisonFixtureName.run(longComparisonTitle);
  for (const [width, height] of [[320,568], [390,844]]) {
    const compact = await open({ width,height });
    await compact.addInitScript(() => localStorage.setItem('binote-compare-v1', JSON.stringify(['fixture_battery', 'fixture_legacy'])));
    const tab = await compact.newPage();
    await tab.goto(origin + '/compare');
    const region = tab.getByRole('region', { name: 'Таблица сравнения' });
    const fullName = region.locator('summary').filter({ hasText: longComparisonTitle });
    await fullName.waitFor();
    await tab.evaluate(() => document.fonts.ready);
    const priceRow = region.getByRole('row').filter({ has: tab.getByRole('rowheader', { name: 'Цена', exact: true }) });
    const priceLabel = priceRow.getByRole('rowheader');
    assert.equal(await priceLabel.innerText(), 'Цена');
    const initialPrice = await priceRow.getByRole('cell').first().boundingBox();
    assert.ok(initialPrice.y + initialPrice.height <= height, `${width}: actual price entirely before the fold, got ${JSON.stringify(initialPrice)}`);
    const stickyX = (await priceLabel.boundingBox()).x;
    const last = region.locator('.comparison-product').last();
    assert.ok((await last.boundingBox()).height < 240, 'the long name does not inflate the collapsed product header');
    await region.evaluate(node => node.scrollTo({ left: node.scrollWidth, behavior: 'instant' }));
    assert.ok(Math.abs((await priceLabel.boundingBox()).x - stickyX) <= 1);
    await fullName.focus();
    await tab.keyboard.press('Enter');
    assert.ok(await fullName.evaluate(node => {
      if (!node.closest('details').open) return false;
      const text = document.createRange();
      text.selectNodeContents(node.querySelector('span'));
      const view = node.getBoundingClientRect();
      return [...text.getClientRects()].every(rect => rect.top >= view.top - 1 && rect.bottom <= view.bottom + 1 && rect.left >= view.left && rect.right <= view.right);
    }), 'the actual long title can be read in full with the keyboard');
    await tab.keyboard.press('Space');
    assert.equal(await fullName.evaluate(node => node.closest('details').open), false);
    const favorite = last.getByRole('button', { name: 'В избранное: ' + longComparisonTitle });
    await favorite.click();
    assert.equal(await favorite.getAttribute('aria-pressed'), 'true');
    const removal = last.getByRole('button', { name: 'Убрать из сравнения: ' + longComparisonTitle });
    await removal.click();
    assert.equal(await region.locator('.comparison-product').count(), 1);
    await compact.close();
  }
  comparisonFixtureName.run('Аккумулятор Acer запасной');

  const continuous = await open({ width: 1920, height: 1080 }, token);
  const continuousTab = await continuous.newPage();
  continuousTab.on('pageerror', error => errors.push(error.message));
  await continuousTab.goto(origin);
  await continuousTab.locator('.category-card').first().waitFor();
  await continuousTab.evaluate(() => document.fonts.ready);
  const shelfActions = continuousTab.locator('.figma-home-actions button');
  const [catalogBox, cartBox] = await Promise.all([shelfActions.first().boundingBox(), shelfActions.last().boundingBox()]);
  assert.deepEqual([catalogBox.x, catalogBox.y, catalogBox.width, catalogBox.height, cartBox.x, cartBox.y, cartBox.height], [30, 966, 358, 84, 418, 966, 84]);
  const shelfCenters = await continuousTab.locator('.figma-home-shelf .category-card').evaluateAll(nodes => nodes.map(node => {
    const box = node.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.closest('button') === node;
  }));
  assert.deepEqual(shelfCenters, Array(8).fill(true), 'the archive buttons only cover decorative tile corners, never the main hit areas');
  await shelfActions.first().click();
  await ready(continuousTab, '.catalog-choices');
  await continuousTab.goto(origin);
  await continuousTab.locator('.figma-home-actions .figma-action-dark').click();
  await ready(continuousTab, '.cart-screen');
  await continuousTab.goto(origin);
  const searchInput = continuousTab.getByRole('searchbox', { name: 'Поиск товаров' });
  await searchInput.fill('FIXTURE-102');
  await searchInput.press('Enter');
  await ready(continuousTab, '.listing-variant-detail');
  assert.match(continuousTab.url(), /\/search\?q=FIXTURE-102/);
  await continuousTab.goto(origin);
  await continuousTab.setViewportSize({ width: 320, height: 568 });
  await searchInput.fill('FIXTURE-100-B');
  await continuousTab.getByRole('button', { name: 'Найти' }).click();
  await ready(continuousTab, '.search-hit .listing-stock');
  assert.match(continuousTab.url(), /\/search\?q=FIXTURE-100-B/);
  await continuousTab.goto(origin);
  const category = continuousTab.getByRole('button', { name: 'Аккумуляторы', exact: true });
  await category.waitFor();
  const names = await checkHomeFlow(continuousTab);
  await category.evaluate(node => { window.__responsiveCategory = node; node.focus(); });
  for (const width of [390, 768, 1501, 1899, 1900, 1920, 2560]) {
    await continuousTab.setViewportSize({ width, height: 900 });
    assert.deepEqual(await checkHomeFlow(continuousTab), names);
    assert.ok(await category.evaluate(node => node === window.__responsiveCategory && node === document.activeElement), 'same focusable category node at every width');
    await checkHeader(continuousTab);
  }
  await continuousTab.getByRole('button', { name: 'Найти' }).focus();
  await continuousTab.setViewportSize({ width: 390, height: 844 });
  assert.ok(await continuousTab.getByRole('button', { name: 'Найти' }).evaluate(node => node === document.activeElement));
  await continuous.close();

  const archiveFixture = await open({ width: 1920, height: 1080 });
  const archiveTab = await archiveFixture.newPage();
  await archiveTab.goto(origin + '/catalog');
  await ready(archiveTab, '.brand-list button');
  const closeCatalog = archiveTab.getByRole('button', { name: 'Закрыть каталог', exact: true });
  const closeBox = await closeCatalog.boundingBox();
  assert.deepEqual([closeBox.x, closeBox.y, closeBox.height], [30, 966, 84]);
  const catalogTail = archiveTab.locator('.catalog-sidebar button').last();
  await catalogTail.focus();
  await catalogTail.click({ trial: true });
  assert.ok(await archiveTab.locator('.catalog-choices').evaluate(node => node.scrollTop > 0), 'all real categories remain keyboard reachable');
  assert.deepEqual(await closeCatalog.boundingBox(), closeBox, 'scrolling the categories does not move or cover the lower actions');
  const alphabetical = archiveTab.getByRole('button', { name: 'По алфавиту', exact: true });
  await alphabetical.click();
  assert.equal(await alphabetical.getAttribute('aria-pressed'), 'true');
  await archiveTab.goto(origin + '/search?q=ZZZ-no-match');
  const noMatch = archiveTab.getByRole('heading', { name: 'Ничего не найдено' });
  await noMatch.waitFor();
  await archiveTab.evaluate(() => document.fonts.ready);
  assert.equal(await noMatch.evaluate(node => {
    const range = document.createRange(); range.selectNodeContents(node);
    return [...range.getClientRects()].filter(rect => rect.width).length;
  }), 2);
  assert.equal((await archiveTab.locator('.figma-search-frame .figma-action-primary').boundingBox()).y, 966);
  await archiveTab.goto(origin + '/broken-fixture-route');
  const backHome = archiveTab.getByRole('button', { name: 'Вернуться на главную' });
  await backHome.waitFor();
  const backBox = await backHome.boundingBox();
  assert.deepEqual([backBox.x, backBox.y, backBox.width, backBox.height], [30, 966, 440, 84]);
  const notFoundArt = await archiveTab.locator('.not-found-figma-art').evaluate(async img => {
    await img.decode();
    const { x, y, width, height } = img.getBoundingClientRect();
    return [Math.round(x), Math.round(y), width, height, img.naturalWidth];
  });
  const expectedArt = [685, -24, 1235, 1229, 1235];
  assert.ok(notFoundArt.slice(0, 4).every((part, index) => Math.abs(part - expectedArt[index]) < 0.1)
    && notFoundArt[4] === expectedArt[4], 'archive 404 art geometry and exact decoded width');
  await backHome.click();
  await ready(archiveTab, '.category-card');
  await archiveFixture.close();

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
  await wideBadgesTab.locator('.store-menu-button .control-badge').getByText('99+', { exact: true }).waitFor();
  assert.equal(await wideBadgesTab.locator('.store-menu-button').getAttribute('aria-description'), 'Корзина, 105 шт.');
  for (const width of [320, 390, 1900, 1920, 2560]) {
    await wideBadgesTab.setViewportSize({ width, height: width <= 390 ? 568 : 1080 });
    if (width > 740) assert.equal(await wideBadgesTab.locator('.store-account-button .control-label').innerText(), 'Мария');
    await checkHeader(wideBadgesTab);
    const signIn = wideBadgesTab.getByRole('button', { name: 'Личный кабинет' });
    await signIn.click({ trial: true });
  }
  await wideBadgesTab.setViewportSize({ width: 1920, height: 1080 });
  await wideBadgesTab.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const gear = wideBadgesTab.getByRole('button', { name: 'Открыть меню' });
  await gear.focus();
  await wideBadgesTab.keyboard.press('Enter');
  const quickCart = wideBadgesTab.getByRole('dialog', { name: 'Разделы сайта' }).getByRole('button', { name: 'Корзина, 105 шт.' });
  await quickCart.focus();
  await wideBadgesTab.keyboard.press('Enter');
  await ready(wideBadgesTab, '.cart-screen');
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
  assert.ok(cueBox.x >= tileBox.x && cueBox.x + cueBox.width < tileBox.x + tileBox.width / 3, 'the compact category icon aligns to the row start');
  await images.close();

  for (const [width, height] of [[390, 844], [1680, 900], [1920, 1080], [2560, 1080], [2560, 1440]]) {
    const photography = await open({ width, height });
    const tab = await photography.newPage();
    const media = api + '/media/fixture_image';
    let broken = false;
    await tab.route(media, route => route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: broken ? 'invalid image data' : '<svg xmlns="http://www.w3.org/2000/svg" width="128" height="72" viewBox="0 0 128 72"><rect x="12" y="21" width="104" height="30" rx="5" fill="#2a323c"/></svg>',
    }));
    await tab.goto(origin + '/product/test-acer-battery');
    await tab.waitForFunction(() => document.querySelector('.detail-image img')?.naturalWidth === 128);
    const mediaArea = await tab.locator('.detail-image').boundingBox();
    assert.ok(mediaArea.height > 160, 'an actual image keeps the gallery');
    broken = true;
    await tab.reload();
    await ready(tab, '.detail-image .product-photo-missing');
    assert.equal(await tab.locator('.detail-image .product-photo-missing').innerText(), 'Нет фото');
    assert.ok((await tab.locator('.detail-image').boundingBox()).height < 48, 'a broken lone image never leaves a giant cabinet');
    await tab.goto(origin + '/product/test-acer-legacy');
    await ready(tab, '.detail-image .product-photo-missing');
    assert.ok((await tab.locator('.detail-image').boundingBox()).height < 48);
    const wide = desktopBrowseLayout(width);
    const [nav, title] = await Promise.all([tab.locator(wide ? '.figma-detail-footer' : '.detail-navigation').boundingBox(), tab.locator('.detail-content h1').boundingBox()]);
    if (wide) assert.ok(title.y + title.height <= nav.y, 'wide navigation stays in flow below the product when its photo is missing');
    else assert.ok(nav.y + nav.height <= title.y, 'compact navigation precedes the product title even without a photo');
    if (width >= 1680) {
      await tab.evaluate(() => document.fonts.ready);
      const rail = tab.locator('.figma-detail-footer');
      const [catalog, brand, buy] = await Promise.all(['.figma-action-primary', '.figma-brand-link', '.purchase-button']
        .map(selector => controlBox(rail.locator(selector))));
      assert.equal(brand.lineCount, 1, `${width}×${height}: standard brand label fits on one line without a photo`);
      assert.equal(buy.lineCount, 1, `${width}×${height}: guest purchase label fits on one line without a photo`);
      for (const control of [brand, buy]) {
        assert.ok(Math.abs(control.top - catalog.top) < 1 && Math.abs(control.height - catalog.height) < 1,
          `${width}×${height}: missing-photo actions align on a single row`);
        assert.ok(control.top + control.height <= height, 'short, in-stock product does not push its controls below the fold');
      }
      await rail.getByRole('button', { name: 'Товары бренда Acer' }).click();
      await ready(tab, '.listing-card');
      assert.equal(new URL(tab.url()).searchParams.get('brand'), 'Acer');
      await tab.goBack();
      await ready(tab, '.detail-image .product-photo-missing');
      await rail.getByRole('button', { name: 'Войти, чтобы добавить в корзину' }).click();
      await tab.waitForURL(/\/login(?:[/?#]|$)/);
    }
    await photography.close();
  }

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
    const favorite = tab.locator(path === '/favorites' ? '.saved-hit .listing-name' : '.binote-saved-description > b');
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
  for (const width of [320, 390, 1440, 1920]) {
    const cookies = await open({ width, height: width === 1920 ? 1080 : width === 320 ? 568 : 844 }, null, true);
    const tab = await cookies.newPage();
    await tab.goto(origin);
    const dialog = tab.getByRole('dialog');
    await dialog.waitFor();
    const privacy = dialog.getByRole('link');
    const necessary = dialog.getByRole('button', { name: 'Принять нужные' });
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
    if (width === 1920) {
      const art = dialog.locator('.cookie-archive-art');
      assert.deepEqual(await art.evaluate(async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }), [1079, 1058]);
      assert.deepEqual([denyBox.left, allowBox.left, denyBox.width, allowBox.width, denyBox.top, allowBox.top, denyBox.height, allowBox.height], [1311, 1649, 308, 241, 966, 966, 84, 84]);
      for (const button of [necessary, allow]) {
        assert.equal(await button.locator('.control-label').evaluate(node => {
          const label = document.createRange();
          label.selectNodeContents(node);
          return [...label.getClientRects()].filter(rect => rect.width > 0).length;
        }), 1, 'Figma desktop choice labels remain on one line');
      }
    }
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
}

try {
  await runChecks();
} finally {
  await browser?.close();
  await storefront?.close();
  await new Promise(resolve => apiServer.close(resolve));
  await rm(temp, { recursive: true, force: true });
}
