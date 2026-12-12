import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.ts';

const db = {
  prepare(sql) {
    return {
      sql,
      bind() { return this; },
      async first() { return this.sql === "SELECT 1 AS ok" ? { ok: 1 } : null; },
      async all() { return { success: true, results: [] }; },
      async run() { return { success: true, meta: { changes: 1 } }; },
    };
  },
  async batch() { return [{ success: true, meta: { changes: 1 } }]; },
};
const env = { DB: db, CORS_ORIGINS: 'https://staging.binote.example' };

test('health endpoint returns service status and request id', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/health'), env);
  assert.equal(response.status, 200);
  assert.ok(response.headers.get('X-Request-Id'));
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'binote-api',
    version: 'v1',
    database: 'ok',
  });
});

test('CORS allows only configured exact origins', async () => {
  const allowed = await worker.fetch(new Request('https://api.example/api/v1/health', {
    headers: { Origin: 'https://staging.binote.example' },
  }), env);
  assert.equal(allowed.headers.get('Access-Control-Allow-Origin'), 'https://staging.binote.example');

  const rejected = await worker.fetch(new Request('https://api.example/api/v1/health', {
    headers: { Origin: 'https://untrusted.example' },
  }), env);
  assert.equal(rejected.headers.has('Access-Control-Allow-Origin'), false);
});

test('preflight rejects origins outside the allowlist', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/health', {
    method: 'OPTIONS',
    headers: { Origin: 'https://untrusted.example' },
  }), env);
  assert.equal(response.status, 403);
});

test('unknown endpoints return a structured 404', async () => {
  const response = await worker.fetch(new Request('https://api.example/unknown'), env);
  assert.equal(response.status, 404);
  assert.equal((await response.json()).error.code, 'NOT_FOUND');
});

test('authenticated endpoints reject requests without a bearer token', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/auth/me'), env);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'UNAUTHORIZED');
});

test('registration validates password strength before touching storage', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'buyer@example.com', fullName: 'Buyer Name', password: 'short' }),
  }), env);
  assert.equal(response.status, 422);
  const payload = await response.json();
  assert.equal(payload.error.code, 'VALIDATION_ERROR');
  assert.equal(payload.error.fields.password, 'Пароль должен содержать от 12 до 128 символов');
});

test('unsupported content types are rejected', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain' },
    body: 'not-json',
  }), env);
  assert.equal(response.status, 415);
  assert.equal((await response.json()).error.code, 'UNSUPPORTED_MEDIA_TYPE');
});

test('OAuth routes fail closed until provider credentials are configured', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/auth/oauth/yandex/start'), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'OAUTH_NOT_CONFIGURED');
});

test('cart, checkout and admin settings are protected by authentication', async () => {
  const cases = [
    ['GET', '/api/v1/cart'],
    ['POST', '/api/v1/checkout/quote'],
    ['GET', '/api/v1/admin/settings'],
  ];
  for (const [method, path] of cases) {
    const response = await worker.fetch(new Request('https://api.example' + path, {
      method,
      ...(method === 'POST' ? { headers: { 'Content-Type': 'application/json' }, body: '{}' } : {}),
    }), env);
    assert.equal(response.status, 401, path);
  }
});

test('super-admin bootstrap is disabled without a Worker secret', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/auth/bootstrap/super-admin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'owner@example.com' }),
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'BOOTSTRAP_NOT_CONFIGURED');
});

test('payment webhook fails closed until provider and secret are configured', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/payments/webhook/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ eventId: 'evt_1', paymentId: 'pay_1', status: 'succeeded', amountKopecks: 1000, currency: 'RUB' }),
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'PAYMENT_WEBHOOK_NOT_CONFIGURED');
});

test('return and notification account endpoints require authentication', async () => {
  for (const path of ['/api/v1/account/returns', '/api/v1/account/notifications']) {
    const response = await worker.fetch(new Request('https://api.example' + path), env);
    assert.equal(response.status, 401, path);
  }
});

test('admin order and return endpoints require authentication', async () => {
  for (const path of ['/api/v1/admin/orders', '/api/v1/admin/returns']) {
    const response = await worker.fetch(new Request('https://api.example' + path), env);
    assert.equal(response.status, 401, path);
  }
});

test('payment webhook rejects malformed signatures when configured', async () => {
  const configured = { ...env, PAYMENT_WEBHOOK_PROVIDER: 'demo', PAYMENT_WEBHOOK_SECRET: 'x'.repeat(40) };
  const response = await worker.fetch(new Request('https://api.example/api/v1/payments/webhook/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Binote-Signature': 'bad' },
    body: JSON.stringify({ eventId: 'evt_1', paymentId: 'pay_1', status: 'succeeded', amountKopecks: 1000, currency: 'RUB' }),
  }), configured);
  assert.equal(response.status, 401);
  assert.equal((await response.json()).error.code, 'INVALID_WEBHOOK_SIGNATURE');
});

test('scheduled reservation expiry releases expired stock and cancels unpaid orders', async () => {
  const statements = [];
  const scheduledDb = {
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...args) { this.args = args; return this; },
      };
    },
    async batch(batchStatements) {
      statements.push(...batchStatements);
      return batchStatements.map(() => ({ success: true, meta: { changes: 0 } }));
    },
  };
  let scheduledPromise;
  worker.scheduled(
    { scheduledTime: Date.now(), cron: '*/5 * * * *' },
    { DB: scheduledDb },
    { waitUntil(promise) { scheduledPromise = promise; } },
  );
  assert.ok(scheduledPromise instanceof Promise);
  await scheduledPromise;
  assert.equal(statements.length, 8);
  assert.match(statements[0].sql, /UPDATE stock_reservations/);
  assert.match(statements[1].sql, /UPDATE variant_stock_reservations/);
  assert.match(statements[2].sql, /UPDATE inventory SET quantity_reserved/);
  assert.match(statements[3].sql, /UPDATE variant_inventory SET quantity_reserved/);
  assert.match(statements[4].sql, /UPDATE orders SET status='cancelled'/);
  assert.match(statements[5].sql, /order_status_history/);
  assert.match(statements[6].sql, /notifications/);
  assert.match(statements[7].sql, /DELETE FROM idempotency_keys/);
  assert.equal(statements[0].args.length, 3);
});
