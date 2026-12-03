const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers');

let t;
test.before(async () => { t = await startServer('security', { authRateLimitMax: 5 }); });
test.after(async () => { await t.stop(); });

test('security headers: CSP, nosniff, no x-powered-by', async () => {
  const r = await t.request('GET', '/health');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(r.headers.get('content-security-policy'), /frame-ancestors 'none'/);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('x-powered-by'), null);
});

test('CORS: arbitrary origins are not reflected when CLIENT_ORIGIN is unset', async () => {
  const r = await t.request('GET', '/health', { headers: { Origin: 'https://evil.example' } });
  assert.equal(r.headers.get('access-control-allow-origin'), null);
});

test('malformed JSON returns 400, oversize body returns 413 (not 500)', async () => {
  const bad = await t.request('POST', '/auth/login', { raw: '{bad', headers: { 'Content-Type': 'application/json' } });
  assert.equal(bad.status, 400);
  const big = await t.request('POST', '/auth/login', { body: { email: 'a'.repeat(20000), password: 'x' } });
  assert.equal(big.status, 413);
});

test('unknown API routes return a JSON 404 without echoing the URL', async () => {
  const r = await t.request('GET', '/nope/<script>');
  assert.equal(r.status, 404);
  assert.equal(JSON.stringify(r.body).includes('script'), false);
});

test('login is rate limited (429 after the configured number of attempts)', async () => {
  const statuses = [];
  for (let i = 0; i < 7; i++) {
    statuses.push((await t.request('POST', '/auth/login', { body: { email: 'x@example.com', password: 'whatever1' } })).status);
  }
  assert.deepEqual(statuses.slice(0, 5), [401, 401, 401, 401, 401]);
  assert.equal(statuses[5], 429);
});
