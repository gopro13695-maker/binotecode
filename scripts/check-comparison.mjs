import assert from 'node:assert/strict';

// Exercise the real product buttons and deep link, not a pre-populated DOM.
export async function checkComparison({ open, origin, sqlite }) {
  const context = await open({ width: 1363, height: 936 });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const products = ['fixture_battery', 'fixture_legacy', 'fixture_keyboard', 'fixture_child_product']
    .map(id => sqlite.prepare('SELECT id, slug, name FROM products WHERE id=?').get(id));
  const label = 'МаксимальнаяНоминальнаяМощностьСовместимогоНоутбука';
  const value = 'A1234PXB1706VFBN5200003210031726546000012670';
  sqlite.prepare('INSERT INTO product_attributes(id,product_id,name,value,unit) VALUES (?,?,?,?,?)')
    .run('comparison_long_parameter', products[0].id, label, value, '');
  const button = name => page.getByRole('button', { name, exact: true });
  const add = async product => {
    await page.goto(origin + '/product/' + product.slug);
    await button('Сравнить').click();
    assert.equal(await button('Сравнить').getAttribute('aria-pressed'), 'true');
  };
  const region = page.getByRole('region', { name: 'Таблица сравнения' });
  const table = region.getByRole('table', { name: 'Характеристики выбранных товаров' });
  const remove = product => button('Убрать из сравнения: ' + product.name);
  const settle = () => page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  try {
    for (const product of products.slice(0, 3)) await add(product);
    await button('Сравнение').click();
    await page.waitForURL('**/compare');
    await table.getByRole('cell', { name: value, exact: true }).waitFor();
    const spec = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) });
    assert.deepEqual(await spec.getByRole('cell').allTextContents(), [value, '—', '—']);
    for (const product of products.slice(0, 3))
      assert.equal(await table.getByRole('columnheader', { name: product.name, exact: true }).count(), 1);
    assert.ok(await table.evaluate(node => [...node.tBodies[0].rows].every(row => [...row.cells].slice(1).every(cell => {
      const headers = cell.headers.split(/\s+/).map(id => document.getElementById(id));
      return headers.includes(row.cells[0]) && row.cells[0].scope === 'row' &&
        headers.includes(node.tHead.rows[0].cells[cell.cellIndex]) && node.tHead.rows[0].cells[cell.cellIndex].scope === 'col';
    }))), 'every value references its actual specification and product headers');

    for (const [width, height] of [[320,568],[390,844],[1199,800],[1200,900],[1363,936],[1440,900],[1679,900],[1680,900],[1920,1080],[2560,1440]]) {
      await page.setViewportSize({ width, height });
      await settle();
      const geometry = await region.evaluate(view => {
        view.scrollLeft = 0;
        const box = view.getBoundingClientRect();
        const cards = [...view.querySelectorAll('.comparison-product')].map(node => node.getBoundingClientRect());
        const labels = [...view.querySelectorAll('.comparison-row-label,.comparison-cell')];
        const spills = labels.filter(node => {
          const bounds = node.getBoundingClientRect(), text = document.createRange();
          text.selectNodeContents(node);
          return [...text.getClientRects()].some(r => r.left < bounds.left - 1 || r.right > bounds.right + 1 || r.bottom > bounds.bottom + 1);
        });
        return {
          fits: cards.every(card => card.left >= box.left - 1 && card.right <= box.right + 1), overflow: view.scrollWidth - view.clientWidth,
          pageWidth: document.documentElement.scrollWidth, spills: spills.map(node => node.textContent),
          columns: cards.map(c => [c.left, c.width]),
        };
      });
      assert.deepEqual(geometry.spills, [], `${width}: long actual labels and values stay in their own cells`);
      assert.equal(geometry.pageWidth, width);
      assert.equal(geometry.fits, width >= 1200, `${width}: three complete columns on desktop; narrow readers can pan`);
      assert.equal(geometry.overflow > 1, !geometry.fits);
      assert.equal(await page.locator('.comparison-scroll-hint').isVisible(), !geometry.fits);
      if (width === 1920) assert.deepEqual(geometry.columns, [[354,496],[874,496],[1394,496]], 'native Figma column anchors');
    }

    await page.setViewportSize({ width: 1363, height: 936 });
    await add(products[3]);
    await button('Сравнение').click();
    await table.getByRole('columnheader', { name: products[3].name }).waitFor();
    await page.locator('.comparison-scroll-hint').waitFor();
    assert.ok(await region.evaluate(view => {
      const label = view.querySelector('.comparison-row-label'), x = label.getBoundingClientRect().left;
      view.scrollLeft = view.scrollWidth;
      const last = view.querySelector('.comparison-product:last-child').getBoundingClientRect();
      return view.scrollLeft > 0 && Math.abs(label.getBoundingClientRect().left - x) <= 1 && last.right <= view.getBoundingClientRect().right + 1;
    }), 'extra products remain reachable without losing the sticky row headers');
    for (const [index, next] of [[1,2], [3,2], [2,0], [0,null]]) {
      await remove(products[index]).press('Enter');
      const target = next === null ? page.getByRole('heading', { name: 'Список сравнения пуст' }) : remove(products[next]);
      await target.waitFor();
      await settle();
      assert.ok(await target.evaluate(node => document.activeElement === node), 'removal returns keyboard focus to the next item or empty state');
    }
    await page.reload();
    const empty = page.getByRole('heading', { name: 'Список сравнения пуст' });
    await empty.waitFor();
    for (const product of products.slice(0, 2)) await add(product);
    await button('Сравнение').click();
    await button('Очистить сравнение').press('Enter');
    await empty.waitFor();
    await settle();
    assert.ok(await empty.evaluate(node => document.activeElement === node));
    assert.deepEqual(errors, []);
    console.log('Chromium: comparison sizing (10 widths), long specifications, table headers, keyboard removal and clear passed');
  } finally {
    sqlite.prepare("DELETE FROM product_attributes WHERE id='comparison_long_parameter'").run();
    await context.close();
  }
}
