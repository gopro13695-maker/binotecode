import assert from 'node:assert/strict';

export async function checkCookieChoices(browser, origin) {
  for (const viewport of [{width:390,height:844}, {width:1920,height:1080}]) {
    const context = await browser.newContext({ viewport });
    try {
      const page = await context.newPage();
      const dialog = page.getByRole('dialog',{name:'Мы используем куки'});
      const opener = page.getByRole('button',{name:'Открыть меню'});
      const menu = page.getByRole('dialog',{name:'Разделы сайта'});
      const policy = page.getByRole('heading',{name:'Согласие на обработку персональных данных',exact:true});
      const choice = () => page.evaluate(() => localStorage.getItem('binote-cookie-choice'));
      const openSettings = async () => {
        await opener.click();
        await menu.getByRole('button',{name:'Настройки cookie'}).click();
        await dialog.waitFor();
      };
      const openPolicy = async () => {
        await dialog.getByRole('link',{name:'Политика конфиденциальности'}).click();
        await policy.waitFor();
        await dialog.waitFor({state:'hidden'});
      };

      await page.goto(origin + '/search?q=Acer');
      await openPolicy();
      assert.equal(await choice(),null,'reading the document must not make a choice');
      await page.goBack();
      await dialog.waitFor({timeout:5000});
      assert.equal(new URL(page.url()).searchParams.get('q'),'Acer');
      assert.equal(await choice(),null);
      assert.ok(await dialog.locator('h2').evaluate(node => document.activeElement === node));
      await dialog.getByRole('button',{name:'Принять все'}).click();
      await dialog.waitFor({state:'hidden'});
      assert.equal(await choice(),'all');

      await openSettings();
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.equal(await choice(),'all','dismissal must not overwrite an existing decision');
      assert.ok(await opener.evaluate(node => document.activeElement === node));
      await openSettings();
      await openPolicy();
      await page.goBack();
      await page.getByRole('heading',{name:'Результаты поиска'}).waitFor();
      assert.equal(await dialog.count(),0,'a visitor with a decision need not choose again');
      assert.equal(await choice(),'all');
      await openSettings();
      await dialog.getByRole('button',{name:'Принять нужные'}).click();
      assert.equal(await choice(),'necessary','an explicit revision still takes effect');
      await page.reload();
      await page.getByRole('heading',{name:'Результаты поиска'}).waitFor();
      assert.equal(await dialog.count(),0);

      // The policy should also be readable on a fresh direct visit.
      // The undecided visitor still receives the original first-visit Escape default.
      await page.evaluate(() => localStorage.removeItem('binote-cookie-choice'));
      await page.goto(origin + '/privacy');
      await policy.waitFor();
      assert.equal(await dialog.count(),0);
      await page.getByRole('button',{name:'На главную',exact:true}).first().click();
      await dialog.waitFor();
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      assert.equal(await choice(),'necessary');
    } finally { await context.close(); }
  }
}
