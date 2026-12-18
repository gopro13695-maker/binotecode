import assert from 'node:assert/strict';

// Hold the real Worker/SQLite response after it has been produced, not for an
// arbitrary number of milliseconds. Other requests still reach the fixture.
async function withHeldResponse(page, url, method, start, whileHeld) {
  const checked = Promise.withResolvers();
  await page.route(url, async route => {
    try {
      const response = await route.fetch();
      try {
        assert.equal(route.request().method(), method);
        assert.equal(response.status(), 200);
        await whileHeld();
      } finally {
        await route.fulfill({ response });
      }
      checked.resolve();
    } catch (error) {
      checked.reject(error);
    }
  }, { times: 1 });
  const [delivered] = await Promise.all([
    page.waitForResponse(r => r.url() === url && r.request().method() === method),
    start(), checked.promise,
  ]);
  assert.equal(await delivered.finished(), null);
}

export async function checkProfileDraft({ open, origin, api, sqlite }) {
  const me = api + '/auth/me';
  const password = 'local profile test password';
  const first = { email: 'profile-first@example.test', fullName: 'Мария Первая' };
  const second = { email: 'profile-second@example.test', fullName: 'Анна Вторая' };
  const register = async account => {
    const response = await fetch(api + '/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...account, password }) });
    assert.equal(response.status, 201);
    return (await response.json()).accessToken;
  };
  const firstToken = await register(first);
  await register(second);
  const context = await open({ width: 1280, height: 900 }, firstToken);
  try {
    const page = await context.newPage();
    const name = page.getByLabel('Имя и фамилия', { exact: true });
    const button = text => page.getByRole('button', { name: text, exact: true });
    const save = button('Сохранить изменения');
    const cancel = button('Отменить');
    const confirmedName = page.locator('.account-user-card b');
    const stored = account => sqlite.prepare('SELECT full_name FROM users WHERE email = ?').get(account.email).full_name;
    const afterPaint = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));

    await withHeldResponse(page, me, 'GET', () => page.goto(origin + '/account?tab=profile'), async () => {
      await name.fill('Напечатано до загрузки');
      assert.equal(await save.isDisabled(), true);
    });
    await confirmedName.getByText(first.fullName, { exact: true }).waitFor();
    await afterPaint();
    assert.equal(await name.inputValue(), 'Напечатано до загрузки', 'initial GET must not replace an in-progress edit');
    await cancel.click();
    assert.equal(await name.inputValue(), first.fullName);
    assert.equal(await save.isDisabled(), true);
    assert.equal(stored(first), first.fullName);

    await name.fill('  Мария Новая  ');
    await withHeldResponse(page, me, 'PATCH', () => save.click(), () => name.fill('Следующая правка'));
    await confirmedName.getByText('Мария Новая', { exact: true }).waitFor();
    assert.equal(stored(first), 'Мария Новая');
    assert.equal(await name.inputValue(), 'Следующая правка', 'a successful PATCH only clears the submitted edit');

    // Keep the same mounted app; a full document reload would hide a draft leak.
    await button('Выйти из аккаунта').click();
    await button('Войти в аккаунт').click();
    await button('Войти по почте и паролю').click();
    await page.getByLabel('Электронная почта', { exact: true }).fill(second.email);
    await page.getByLabel('Пароль', { exact: true }).fill(password);
    await withHeldResponse(page, me, 'GET', () => button('Войти').click(), async () => {
      await button('Личные данные').click();
      assert.equal(await name.inputValue(), second.fullName, 'draft from the previous session must not appear');
      await name.fill('Анна Новая');
      await save.click();
      await confirmedName.getByText('Анна Новая', { exact: true }).waitFor();
    });
    await afterPaint();
    assert.equal(await name.inputValue(), 'Анна Новая', 'a stale pre-save GET must not undo the confirmed name');
    assert.equal(await save.isDisabled(), true);
    assert.equal(await cancel.isDisabled(), true);
    assert.equal(stored(second), 'Анна Новая');
    assert.equal(stored(first), 'Мария Новая');
    console.log('Chromium/SQLite: delayed profile GET, Cancel, save during editing and account switch passed');
  } finally {
    await context.close();
  }
}
