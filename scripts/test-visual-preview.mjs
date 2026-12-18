import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { build, preview } from 'vite';

const artifact = process.env.BINOTE_PREVIEW_SCREENSHOT_DIR;
const dir = await mkdtemp(join(tmpdir(), 'binote-visual-preview-'));
const opened = [];
let browser;
async function deploy(mode, branch) {
  process.env.VERCEL_ENV = 'preview';
  process.env.VERCEL_GIT_COMMIT_REF = branch;
  delete process.env.VITE_API_BASE_URL;
  const outDir = join(dir, mode);
  await build({ build: {outDir, emptyOutDir: true}, logLevel: 'warn' });
  const app = await preview({ build: {outDir}, preview: { host: '127.0.0.1', port: 0 }, logLevel: 'warn' });
  opened.push(app);
  return 'http://127.0.0.1:' + app.httpServer.address().port;
}
try {
  const visual = await deploy('candidate', 'binote/release-candidate');
  const unrelated = await deploy('unrelated', 'another-branch');
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? {executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE} : {}),
    args: ['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],
  });
  for (const [width, height] of [[320,568],[1200,850],[1363,936],[1440,900],[1679,900],[1920,1080]]) {
    const context = await browser.newContext({viewport:{width,height}});
    try {
      await context.route('**/*', req => {
        assert.equal(new URL(req.request().url()).origin, visual, 'the isolated design preview must not contact a shop API');
        return req.continue();
      });
      const page = await context.newPage();
      await page.goto(visual);
      const consent = page.locator('.store-cookie[open]');
      await consent.waitFor();
      const bounds = await consent.boundingBox();
      if(width>=1200) {
        assert.ok(bounds && bounds.width >= width-1 && bounds.height >= height-1);
        assert.ok(await consent.locator('.cookie-archive-art').isVisible());
        const options = await consent.locator('.store-cookie-actions button').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect()));
        assert.ok(options.every(option=>option.height >= 44 && option.bottom <= height+1));
        assert.ok(Math.abs(options[0].top-options[1].top)<1);
      } else assert.ok(bounds && bounds.width < width);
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
      assert.equal(row,width<1200?2:4);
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
        const dock = await page.locator('.figma-home-shelf').evaluate(shelf => ({
          tiles: shelf.querySelector('.category-grid').getBoundingClientRect().bottom,
          bottoms: [...shelf.querySelectorAll('.figma-home-actions button')].map(button=>button.getBoundingClientRect().bottom),
        }));
        const edge = height-30*Math.min(1,width/1920);
        const expected = Math.max(edge, dock.tiles);
        assert.equal(dock.bottoms.length,2);
        for (const bottom of dock.bottoms) assert.ok(Math.abs(bottom-expected)<1.5, 'shared bottom edge at '+width+': '+JSON.stringify(dock));

      }
      if (artifact) await page.screenshot({path:join(artifact,'preview-'+width+'.png')});
      await shelf.getByRole('button',{name:'Аккумуляторы',exact:true}).click();
      await page.getByText('Товары не подключены к этому превью',{exact:true}).waitFor();
      assert.equal(await page.locator('.listing-card').count(),0,'no dummy commerce content');
    } finally { await context.close(); }
  }
  const ordinary = await browser.newPage();
  await ordinary.addInitScript(() => localStorage.setItem('binote-cookie-choice','necessary'));
  await ordinary.goto(unrelated);
  await ordinary.getByText('Сервер магазина ещё не подключён к этой версии сайта.',{exact:true}).waitFor();
  assert.equal(await ordinary.locator('.category-card').count(),0,'do not leak the design fallback into unrelated builds');
  console.log('Protected preview only: 8 exact illustrated categories, 6 viewport checks, navigation to explicitly unconnected products; no requests to a real shop.');
} finally {
  await browser?.close();
  for (const app of opened) await app.close();
  await rm(dir,{recursive:true,force:true});
}
