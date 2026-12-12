import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/index.ts';

const env = { CORS_ORIGINS: 'https://staging.binote.example' };

test('health endpoint returns service status and request id', async () => {
  const response = await worker.fetch(new Request('https://api.example/api/v1/health'), env);
  assert.equal(response.status, 200);
  assert.ok(response.headers.get('X-Request-Id'));
  assert.deepEqual(await response.json(), {
    status: 'ok',
    service: 'binote-api',
    version: 'v1',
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
