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

test('warehouse lookup and brand creation are protected by admin authentication', async () => {
  const warehouse = await worker.fetch(new Request('https://api.example/api/v1/admin/warehouses'), env);
  assert.equal(warehouse.status, 401);
  const brand = await worker.fetch(new Request('https://api.example/api/v1/admin/brands', {
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'Test',slug:'test'})
  }),env);
  assert.equal(brand.status,401);
});

test('category permission rule reads are protected by admin authentication', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/admin/categories/cat_batteries/permissions'), env);
  assert.equal(response.status, 401);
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
  assert.equal(statements.length, 9);
  assert.match(statements[0].sql, /UPDATE stock_reservations/);
  assert.match(statements[1].sql, /UPDATE variant_stock_reservations/);
  assert.match(statements[2].sql, /UPDATE inventory SET quantity_reserved/);
  assert.match(statements[3].sql, /UPDATE variant_inventory SET quantity_reserved/);
  assert.match(statements[4].sql, /UPDATE orders SET status='cancelled'/);
  assert.match(statements[5].sql, /order_status_history/);
  assert.match(statements[6].sql, /notifications/);
  assert.match(statements[7].sql, /DELETE FROM idempotency_keys/);
  assert.match(statements[8].sql, /DELETE FROM auth_rate_limits/);
  assert.equal(statements[0].args.length, 3);
});


async function signedWebhookRequest(secret, payload) {
  const raw = JSON.stringify(payload);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = Array.from(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw))), byte => byte.toString(16).padStart(2, '0')).join('');
  return new Request('https://api.example/api/v1/payments/webhook/demo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Binote-Signature': `sha256=${signature}` },
    body: raw,
  });
}

function paymentWebhookDb({ reservations = [{ id: 'reservation_1', warehouse_id: 'warehouse_1', product_id: 'product_1', variant_id: null, quantity: 2 }], failBatch = false } = {}) {
  const batches = [];
  return {
    batches,
    prepare(sql) {
      return {
        sql,
        bind(...args) { this.args = args; return this; },
        async first() {
          if (sql.includes('FROM payments WHERE id=?')) return { id: 'payment_1', order_id: 'order_1', status: 'pending', amount_kopecks: 25000, currency: 'RUB' };
          if (sql.includes('FROM payment_events WHERE provider=?')) return null;
          if (sql.includes('FROM orders WHERE id=?')) return { id: 'order_1', status: 'pending_payment', payment_status: 'pending' };
          return null;
        },
        async all() { return { success: true, results: reservations }; },
        async run() { return { success: true, meta: { changes: 1 } }; },
      };
    },
    async batch(statements) {
      batches.push(statements);
      if (failBatch) throw new Error('simulated D1 constraint failure');
      return statements.map(() => ({ success: true, meta: { changes: 1 } }));
    },
  };
}

test('successful payment webhook gates every stock movement behind successful reservation consumption', async () => {
  const secret = 's'.repeat(40);
  const webhookDb = paymentWebhookDb();
  const response = await worker.fetch(await signedWebhookRequest(secret, {
    eventId: 'evt_success_1', paymentId: 'payment_1', status: 'succeeded', amountKopecks: 25000, currency: 'RUB',
  }), { DB: webhookDb, PAYMENT_WEBHOOK_PROVIDER: 'demo', PAYMENT_WEBHOOK_SECRET: secret });
  assert.equal(response.status, 200);
  const sql = webhookDb.batches[0].map(statement => statement.sql);
  assert.ok(sql.some(statement => statement.includes("UPDATE inventory SET quantity_on_hand=quantity_on_hand-?")));
  assert.ok(sql.some(statement => statement.includes("UPDATE stock_reservations SET status='consumed'")));
  assert.ok(sql.some(statement => statement.includes("INSERT INTO inventory_movements") && statement.includes("SELECT")));
  assert.ok(sql.filter(statement => statement.includes("SELECT json('!') WHERE changes()=0")).length >= 4);
});

test('payment webhook rolls back the complete event when a guarded D1 batch fails', async () => {
  const secret = 's'.repeat(40);
  const webhookDb = paymentWebhookDb({ failBatch: true });
  const response = await worker.fetch(await signedWebhookRequest(secret, {
    eventId: 'evt_failure_1', paymentId: 'payment_1', status: 'succeeded', amountKopecks: 25000, currency: 'RUB',
  }), { DB: webhookDb, PAYMENT_WEBHOOK_PROVIDER: 'demo', PAYMENT_WEBHOOK_SECRET: secret });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, 'PAYMENT_PROCESSING_CONFLICT');
  assert.equal(webhookDb.batches.length, 1);
});

test('payment webhook refuses to confirm an order without active stock reservations', async () => {
  const secret = 's'.repeat(40);
  const webhookDb = paymentWebhookDb({ reservations: [] });
  const response = await worker.fetch(await signedWebhookRequest(secret, {
    eventId: 'evt_no_reservation', paymentId: 'payment_1', status: 'succeeded', amountKopecks: 25000, currency: 'RUB',
  }), { DB: webhookDb, PAYMENT_WEBHOOK_PROVIDER: 'demo', PAYMENT_WEBHOOK_SECRET: secret });
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error.code, 'ORDER_RESERVATION_MISSING');
  assert.equal(webhookDb.batches.length, 0);
});


test('YooKassa notification endpoint fails closed until merchant credentials are configured', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/payments/webhook/yookassa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'notification', event: 'payment.succeeded', object: { id: 'provider_payment_1' } }),
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'PAYMENT_PROVIDER_NOT_CONFIGURED');
});

test('order payment creation requires an authenticated customer', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/orders/order_1/payment', {
    method: 'POST',
  }), env);
  assert.equal(response.status, 401);
});

test('admin refund endpoint requires authentication', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/admin/payments/payment_1/refunds', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': 'refund-key-123' },
    body: JSON.stringify({ amountKopecks: 1000, reason: 'Возврат' }),
  }), env);
  assert.equal(response.status, 401);
});

test('catalog import endpoint requires authentication', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/admin/catalog/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ warehouseId: 'warehouse_staging_moscow', rows: [] }),
  }), env);
  assert.equal(response.status, 401);
});

test('YooKassa refund notifications fail closed until merchant credentials are configured', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/payments/webhook/yookassa', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'notification', event: 'refund.succeeded', object: { id: 'provider_refund_1' } }),
  }), env);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).error.code, 'PAYMENT_PROVIDER_NOT_CONFIGURED');
});

test('login is throttled by hashed identity bucket before credential lookup', async () => {
  const calls = [];
  const throttledDb = {
    prepare(sql) {
      return {
        sql,
        args: [],
        bind(...args) { this.args = args; return this; },
        async first() {
          calls.push({ sql: this.sql, args: this.args });
          if (this.sql.includes('INSERT INTO auth_rate_limits')) {
            return { attempts: 8, blocked_until: Date.now() + 60_000 };
          }
          return null;
        },
        async run() { return { success: true, meta: { changes: 1 } }; },
        async all() { return { success: true, results: [] }; },
      };
    },
    async batch() { return []; },
  };
  const response = await worker.fetch(new Request('https://api.example/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
    body: JSON.stringify({ email: 'buyer@example.com', password: 'not-the-password' }),
  }), { ...env, DB: throttledDb });
  assert.equal(response.status, 429);
  assert.equal((await response.json()).error.code, 'AUTH_RATE_LIMITED');
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /ON CONFLICT\(bucket_hash\) DO UPDATE/);
  assert.match(calls[0].sql, /RETURNING attempts, blocked_until/);
  assert.equal(calls[0].args[0].length, 64);
  assert.equal(calls[0].args[0].includes('buyer@example.com'), false);
});

test('product image administration endpoints require authentication', async () => {
  const cases = [
    ['GET', '/api/v1/admin/products/product-1/images'],
    ['POST', '/api/v1/admin/products/product-1/images'],
    ['DELETE', '/api/v1/admin/products/product-1/images/image-1'],
  ];
  for (const [method, path] of cases) {
    const response = await worker.fetch(new Request('https://api.example' + path, {
      method,
      ...(method === 'POST' ? { headers: { 'Content-Type': 'image/png' }, body: new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]) } : {}),
    }), env);
    assert.equal(response.status, 401, path);
  }
});
