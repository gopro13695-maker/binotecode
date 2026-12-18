import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const temp = await mkdtemp(join(tmpdir(), 'binote-button-icon-motion-'));
let browser, server;
try {
  await build({
    stdin: {
      resolveDir: process.cwd(), sourcefile: 'lab.tsx', loader: 'tsx',
      contents: `
        import {createRoot} from 'react-dom/client';
        import {BUTTON_MOTION_NAMES, ButtonIconMotion} from './src/motion/ButtonIconMotion';
        createRoot(document.querySelector('main')!).render(<>
          {BUTTON_MOTION_NAMES.map(name => <button key={name} data-probe={name} aria-label={name}
            aria-pressed={name === 'heart' ? false : undefined}>
            <span className="control-icon"><ButtonIconMotion name={name}/></span>
          </button>)}
          <button data-probe="disabled" disabled><span className="control-icon"><ButtonIconMotion name="cart"/></span></button>
        </>);
      `,
    },
    jsx: 'automatic', bundle: true, minify: true, outfile: join(temp, 'lab.js'),
  });
  await writeFile(join(temp, 'index.html'), `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="/lab.css"><style>
    main{display:grid;grid-template-columns:repeat(7,48px);gap:8px}button{width:48px;height:48px;display:grid;place-items:center;color:#202124;background:#fff;border:1px solid #ccc;padding:0}
    .control-icon{height:var(--test-size,24px);width:var(--test-size,24px);display:block}
    </style><main></main><script src="/lab.js"></script>`);
  server = createServer((request,response) => {
    const file = request.url === '/' ? 'index.html' : basename(request.url);
    const type = {'index.html':'text/html','lab.js':'text/javascript','lab.css':'text/css'}[file];
    if (!type) {response.writeHead(404).end();return;}
    readFile(join(temp,file)).then(body => response.writeHead(200,{'content-type':type}).end(body)).catch(() => response.writeHead(500).end());
  });
  await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  browser = await chromium.launch({
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {}),
    args: ['--no-sandbox','--disable-dev-shm-usage','--no-zygote'],
  });
  const page = await browser.newPage({ viewport:{width:920,height:700} });
  await page.goto(origin);
  const buttons = page.locator('button[data-probe]:not(:disabled)');
  await buttons.first().waitFor();
  const names = await buttons.evaluateAll(nodes => nodes.map(node => node.dataset.probe));
  assert.ok(names.length === 34 && new Set(names).size === names.length);
  for (const name of names) {
    await page.mouse.move(900, 20);
    const button = page.getByRole('button',{name,exact:true});
    const motion = button.locator('.btn-icon-motion');
    const before = await button.boundingBox();
    assert.equal(await motion.evaluate(node => getComputedStyle(node).opacity), '0');
    await button.hover();
    const seen = await button.evaluate(node => {
      const layers = [...node.querySelectorAll('.btn-icon-motion')];
      const animations = node.getAnimations({subtree:true});
      const internal = animations.filter(a=>layers.some(layer=>layer.contains(a.effect.target) && layer!==a.effect.target));
      for (const a of animations) {a.pause();a.currentTime=340;}
      return {layers:internal.length, durations:internal.map(a=>[a.effect.getTiming().duration,a.effect.getTiming().iterations]),label:node.getAttribute('aria-label')};
    });
    assert.ok(seen.layers > 0, name + ' must animate at least one internal layer');
    assert.ok(seen.durations.every(([duration,iterations]) => duration <= 800 && iterations === 1), name + ' plays once');
    assert.equal(await motion.evaluate(node => getComputedStyle(node).opacity), '1');
    assert.equal(await motion.getAttribute('aria-hidden'), 'true');
    assert.equal(seen.label,name);
    assert.deepEqual(await button.boundingBox(),before, name + ' does not move its button');
    await page.mouse.move(900,20);
    assert.equal(await motion.evaluate(node => getComputedStyle(node).opacity), '0', name + ' restores static state after leaving');
  }
  const disabled = page.locator('[data-probe=disabled]');
  await disabled.hover({force:true});
  assert.equal(await disabled.evaluate(node=>node.getAnimations({subtree:true}).length),0);
  await page.mouse.move(900,20);
  await page.keyboard.press('Tab');
  const first = buttons.first();
  assert.ok(await first.evaluate(node => node.matches(':focus-visible')));
  assert.ok((await first.evaluate(node => node.getAnimations({subtree:true}).length)) > 1);

  for (const mode of [{reducedMotion:'reduce'},{isMobile:true,hasTouch:true,viewport:{width:390,height:844}}]) {
    const inactive = await browser.newPage(mode);
    await inactive.goto(origin);
    const button = inactive.getByRole('button',{name:'cart',exact:true});
    if (mode.hasTouch) await button.tap(); else await button.hover();
    assert.equal(await button.evaluate(node=>node.getAnimations({subtree:true}).length),0);
    assert.equal(await button.locator('svg').evaluate(node=>getComputedStyle(node).opacity),'0');
    await inactive.close();
  }
  console.log(`Chromium: ${names.length} named SVG drawings, internal-only one-shots, fixed hit targets, reduced motion, disabled/touch guards and keyboard activation.`);
} finally {
  await browser?.close();
  if (server) await new Promise(resolve => server.close(resolve));
  await rm(temp,{recursive:true,force:true});
}
