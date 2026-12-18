import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';
import { checkCookieChoices } from './check-cookie-choices.mjs';

const artifact = process.env.BINOTE_PREVIEW_SCREENSHOT_DIR;
const dir = await mkdtemp(join(tmpdir(), 'binote-visual-preview-'));
const opened = [];
let browser;
async function deploy(mode, branch, apiBase) {
  process.env.VERCEL_ENV = 'preview';
  process.env.VERCEL_GIT_COMMIT_REF = branch;
  if (apiBase) process.env.VITE_API_BASE_URL = apiBase;
  else delete process.env.VITE_API_BASE_URL;
  const outDir = join(dir, mode);
  await build({ build: {outDir, emptyOutDir: true}, logLevel: 'warn' });
  const app = await preview({ build: {outDir}, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'warn' });
  opened.push(app);
  return 'http://127.0.0.1:' + app.httpServer.address().port;
}
const zeroClaims = /(?:Найдено|Товаров):\s*0|Ничего\s+не\s+найдено|Товары не найдены/i;
async function assertUnconnected(page) {
  const main = page.getByRole('main');
  // textContent also checks visually hidden counts announced to screen readers.
  assert.doesNotMatch(await main.textContent(), zeroClaims, 'an unavailable catalog is not an empty catalog');
  await main.getByRole('heading', {name:'Товары не подключены к этому превью'}).waitFor();
  assert.equal(await main.locator('.listing-card,.figma-search-empty').count(),0);
}
try {
  const visual = await deploy('candidate', 'binote/release-candidate');
  const unrelated = await deploy('unrelated', 'another-branch');
  const configured = await deploy('configured', 'binote/release-candidate', '/api/v1');
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {}),
    args: ['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],
  });
  await checkCookieChoices(browser, visual);
  for (const [width, height] of [[320,568],[390,844],[667,375],[1024,768],[1200,700],[1363,936],[1440,900],[1679,900],[1680,800],[1920,1080],[2560,1080]]) {
    const context = await browser.newContext({viewport:{width,height}});
    try {
      await context.route('**/*', req => {
        assert.equal(new URL(req.request().url()).origin, visual, 'the isolated design preview must not contact a shop API');
        assert.doesNotMatch(new URL(req.request().url()).pathname, /^\/api\//, 'no same-origin shop requests in the taxonomy-only preview either');
        return req.continue();
      });
      const page = await context.newPage();
      await page.goto(visual);
      const consent = page.locator('.store-cookie[open]');
      await consent.waitFor();
      const bounds = await consent.boundingBox();
      // Only the original design formats assert full-bleed cookie geometry.
      // Ultrasmall, short and ultrawide additions below exercise the home dock.
      if ((width >= 1200 && width <= 1679) || width === 1920) {
        assert.ok(bounds && bounds.width >= width-1 && bounds.height >= height-1);
        assert.ok(await consent.locator('.cookie-archive-art').isVisible());
        const options = await consent.locator('.store-cookie-actions button').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect()));
        assert.ok(options.every(option=>option.height >= 44 && option.bottom <= height+1));
        assert.ok(Math.abs(options[0].top-options[1].top)<1);
      } else if (width < 1200) assert.ok(bounds && bounds.width < width);
      if (artifact) await page.screenshot({path:join(artifact,'preview-cookie-'+width+'.png')});
      await consent.getByRole('button',{name:'Принять нужные',exact:true}).click();
      await consent.waitFor({state:'hidden'});
      const shelf = page.getByRole('group',{name:'Категории товаров',exact:true});
      await shelf.waitFor();
      const names = await shelf.getByRole('button').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label')));
      assert.equal(names.length,8);
      assert.equal(names[0],'Материнские платы');
      assert.equal(names.at(-1),'Аккумуляторы');
      assert.equal(await page.getByRole('button',{name:'Разъёмы питания',exact:true}).count(),1);
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await shelf.locator('img').count(),8);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth+1), 'no horizontal overflow at '+width);
      const row = await shelf.getByRole('button').evaluateAll(nodes=>nodes.filter(node=>Math.abs(node.getBoundingClientRect().top-nodes[0].getBoundingClientRect().top)<1).length);
      if (width < 620 || width >= 1200) assert.equal(row,width<1200?2:4);
      if (width>=1200) {
        const browse = page.locator('.figma-home-actions .figma-action-primary');
        const ink = await browse.evaluate(node => {
          const label=node.querySelector('.control-label'), range=document.createRange(), bounds=node.getBoundingClientRect();
          range.selectNodeContents(label);
          return [...range.getClientRects()].filter(rect=>rect.width>0).map(rect=>({top:rect.top,within:rect.left>=bounds.left&&rect.right<=bounds.right}));
        });
        assert.ok(ink.every(rect=>rect.within) && new Set(ink.map(rect=>rect.top)).size===1,'the Figma catalog CTA is a single unclipped line at '+width);
        const input = page.getByRole('searchbox',{name:'Поиск товаров'}), submit = page.getByRole('button',{name:'Найти',exact:true});
        const [i,s] = await Promise.all([input.boundingBox(),submit.boundingBox()]);
        assert.ok(i && s && s.width>=44 && s.height>=44 && s.x<i.x+i.width/2);
        const rail = await page.locator('.store-header').evaluate(header => {
          const rect = node => {const r=node.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
          const search = rect(header.querySelector('.store-search'));
          const tools = [...header.querySelectorAll('.store-header-tools > button,.figma-header-city')].filter(node=>node.getClientRects().length);
          return {search, controls:tools.map(rect), round:tools.filter(node=>node.matches('.figma-header-tool,.store-menu-button')).map(rect)};
        });
        assert.equal(rail.controls.length,6);
        for (const control of rail.controls) {
          assert.ok(Math.abs(control.h-rail.search.h)<=1.1 && Math.abs(control.y-rail.search.y)<=1.1, 'aligned masthead at '+width+': '+JSON.stringify(rail));
        }
        assert.equal(rail.round.length,4);
        for (const circle of rail.round) assert.ok(Math.abs(circle.w-circle.h)<=1.1 && circle.w>=44, 'equal round targets at '+width+': '+JSON.stringify(rail));
      }
      const actions = page.getByRole('navigation', {name:'Быстрые действия'});
      const dockState = () => actions.evaluate(nav => ({
        position: getComputedStyle(nav).position,
        scroll: window.scrollY,
        buttons: [...nav.querySelectorAll('button')].map(button => {
          const r = button.getBoundingClientRect();
          return [r.left, r.right, r.bottom, r.height];
        }),
      }));
      const edge = height - (width >= 1680 ? 30 : width >= 1200 ? 30 * width / 1920 : width <= 620 ? 12 : 10);
      const initial = await dockState();
      assert.equal(initial.position, 'fixed');
      assert.equal(initial.buttons.length, 2);
      for (const [left, right, bottom, size] of initial.buttons) {
        assert.ok(left >= 0 && right <= width && Math.abs(bottom-edge) < 1.5 && size >= 44, 'visible bottom controls at '+width);
      }
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      const scrolled = await dockState();
      assert.ok(scrolled.scroll > 0, 'the page must actually scroll at '+width);
      assert.deepEqual(scrolled.buttons, initial.buttons, 'both controls stay in place while scrolling at '+width);
      const lastCategory = page.getByRole('button',{name:'Разъёмы питания',exact:true});
      const lastBounds = await lastCategory.boundingBox();
      assert.ok(lastBounds.y + lastBounds.height <= edge - initial.buttons[0][3], 'last category clears the fixed rail at '+width);
      await lastCategory.click({trial:true});
      await actions.getByRole('button',{name:/^Корзина/}).click();
      await page.getByRole('heading',{name:'Войдите, чтобы открыть корзину'}).waitFor();
      assert.equal(await page.locator('.figma-home-actions').count(),0,'homepage dock does not leak to the cart');
      await page.goto(visual);
      await page.getByRole('navigation',{name:'Быстрые действия'}).getByRole('button',{name:'Открыть каталог',exact:true}).click();
      await page.getByRole('heading',{name:'Каталог',exact:true}).waitFor();
      await page.goto(visual);
      if (artifact) await page.screenshot({path:join(artifact,'preview-'+width+'.png')});
      await shelf.getByRole('button',{name:'Аккумуляторы',exact:true}).click();
      await page.getByText('Товары не подключены к этому превью',{exact:true}).waitFor();
      assert.equal(await page.locator('.listing-card').count(),0,'no dummy commerce content');
      const search = page.getByRole('searchbox',{name:'Поиск товаров'});
      await search.fill('Аккумулятор');
      await search.press('Enter');
      await page.getByRole('heading',{name:'Результаты поиска'}).waitFor();
      await assertUnconnected(page);
      if (artifact) await page.screenshot({path:join(artifact,'preview-search-unconnected-'+width+'.png')});
      await page.goto(visual + '/products?category=' + encodeURIComponent('Аккумуляторы') + '&brand=Acer');
      await assertUnconnected(page);
      assert.equal(await page.getByRole('button',{name:'Фильтры'}).isEnabled(),false);
      if (artifact) await page.screenshot({path:join(artifact,'preview-list-unconnected-'+width+'.png')});
    } finally { await context.close(); }
  }
  const contacts = await browser.newPage();
  await contacts.addInitScript(() => localStorage.setItem('binote-cookie-choice','necessary'));
  for (const [width,height] of [[1363,936],[1679,945],[1680,945],[1920,1080],[2560,1080]]) {
    await contacts.setViewportSize({width,height});
    await contacts.goto(visual + '/contacts');
    const schematic = contacts.locator('.schematic-map');
    await schematic.waitFor();
    await schematic.evaluate(async node => {
      const assetPath = '/assets/binote-location-blocks.svg';
      if (!getComputedStyle(node).backgroundImage.includes(assetPath)) {
        throw new Error('The desktop design should keep its map across the breakpoint');
      }
      const asset = new Image();
      asset.src = assetPath;
      await asset.decode();
      if (asset.naturalWidth !== 1092 || asset.naturalHeight !== 286) throw new Error('Unexpected map source dimensions');
    });
    const mapBox = await schematic.boundingBox();
    assert.ok(Math.abs(mapBox.height - mapBox.width * 286 / 1092) < 1, 'map must not letterbox at '+width);
    const mapLink = contacts.getByRole('link',{name:'Найти здание на карте'});
    assert.ok((await mapLink.getAttribute('href')).startsWith('https://yandex.ru/maps/'));
    if (artifact) await schematic.screenshot({path:join(artifact,'preview-map-'+width+'.png')});
  }
  await contacts.close();
  // The text box can overflow its own button without causing document overflow.
  const auth = await browser.newPage({ reducedMotion: 'reduce' });
  await auth.route('**/*', req => {
    assert.equal(new URL(req.request().url()).origin, visual, 'auth layout checks must stay on the local preview');
    return req.continue();
  });
  await auth.addInitScript(() => localStorage.setItem('binote-cookie-choice', 'necessary'));
  for (const [width, height] of [[320,568], [360,800], [375,812], [390,844], [414,896], [568,320], [667,375], [1920,1080]]) {
    await auth.setViewportSize({width,height});
    for (const path of ['/login','/login/password','/login/email','/login/code']) {
      await auth.goto(visual + path);
      const register = auth.getByRole('button', {name:'Зарегистрироваться',exact:true});
      await register.waitFor();
      await auth.evaluate(() => document.fonts.ready);
      assert.ok(await register.evaluate(button => {
        const range = document.createRange();
        range.selectNodeContents(button.querySelector('.control-label'));
        const box = button.getBoundingClientRect(), ink = range.getBoundingClientRect();
        return ink.left >= box.left && ink.right <= box.right && box.height >= 44;
      }), `${width}×${height} ${path}: the whole registration label must fit its button`);
      if (path === '/login') {
        const card = auth.locator('.binote-auth-choice'), staff = auth.getByRole('button',{name:'Вход для сотрудников',exact:true});
        const [frame, last, link] = await Promise.all([card.boundingBox(),register.boundingBox(),staff.boundingBox()]);
        assert.ok(last.y + last.height <= frame.y + frame.height && frame.y + frame.height <= link.y,
          `${width}×${height}: registration inside card, staff link below card`);
        if (width === 1920) assert.deepEqual(frame,{x:460,y:190,width:1000,height:800});
      }
      await register.click();
      await auth.getByRole('heading', {name:'Регистрация',exact:true}).waitFor();
    }
  }
  await auth.close();
  const ordinary = await browser.newPage();
  await ordinary.addInitScript(() => localStorage.setItem('binote-cookie-choice','necessary'));
  await ordinary.goto(unrelated);
  await ordinary.getByText('Сервер магазина ещё не подключён к этой версии сайта.',{exact:true}).waitFor();
  assert.equal(await ordinary.locator('.category-card').count(),0,'do not leak the design fallback into unrelated builds');
  // A candidate with an actual API URL must use the API, even when it fails.
  // A successful empty response is the only one that should produce a zero count.
  const live = await browser.newPage({viewport:{width:390,height:844}});
  await live.addInitScript(() => localStorage.setItem('binote-cookie-choice','necessary'));
  await live.route('**/api/v1/catalog/categories', route => route.fulfill({ json:{items:[]} }));
  let failed = true;
  await live.route('**/api/v1/products?**', route => route.fulfill(failed
    ? {status:503, json:{error:{message:'Загрузка товаров временно недоступна'}}}
    : {json:{items:[],pages:1}}));
  for (const [url, error, empty, count] of [
    ['/search?q=Acer', 'Не удалось выполнить поиск', 'Ничего не найдено', 'Найдено: 0'],
    ['/products?brand=Acer', 'Не удалось загрузить товары', 'Товары не найдены', 'Товаров: 0'],
  ]) {
    failed = true;
    await live.goto(configured + url);
    await live.getByRole('alert').getByRole('heading',{name:error}).waitFor();
    assert.doesNotMatch(await live.getByRole('main').textContent(),zeroClaims);
    failed = false;
    await live.getByRole('button',{name:'Повторить'}).click();
    await live.getByRole('heading',{name:empty}).waitFor();
    assert.ok((await live.getByRole('main').textContent()).includes(count), 'verified empty list retains its count');
  }
  console.log('Protected preview: categories, search and direct listing across 11 viewports, fixed home actions through scroll/navigation, no shop requests or false empty results. Configured API: outage, retry and real zero results; unrelated builds keep their error state. 32 sign-in layouts and 5 desktop map cases passed.');
  console.log('Cookie choices on mobile and desktop: pending decision on Back, saved decision preserved on Escape, policy readable on entry, first-visit default unchanged.');
} finally {
  await browser?.close();
  for (const app of opened) await app.close();
  await rm(dir,{recursive:true,force:true});
}
