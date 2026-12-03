const test = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { startServer } = require('./helpers');

let t;
test.before(async () => { t = await startServer('auth'); });
test.after(async () => { await t.stop(); });

test('register returns 201, a token and no password', async () => {
  const { res } = await t.register('new@example.com', 'New User');
  assert.equal(res.status, 201);
  assert.ok(res.body.token);
  assert.equal(res.body.user.email, 'new@example.com');
  assert.equal(JSON.stringify(res.body).includes('password'), false);
});

test('register rejects duplicate email (409), case-insensitively', async () => {
  const r = await t.request('POST', '/auth/register', { body: { name: 'Dup', email: 'NEW@example.com', password: 'password123' } });
  assert.equal(r.status, 409);
});

test('register rejects weak/invalid input with 400', async () => {
  for (const body of [{}, { name: 'A', email: 'bad', password: 'password123' }, { name: 'A', email: 'a@b.co', password: 'short' }]) {
    const r = await t.request('POST', '/auth/register', { body });
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.ok(r.body.message);
  }
});

test('login succeeds with correct credentials', async () => {
  const r = await t.request('POST', '/auth/login', { body: { email: 'new@example.com', password: 'password123' } });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
});

test('login: wrong password and unknown email give the same 401 message', async () => {
  const a = await t.request('POST', '/auth/login', { body: { email: 'new@example.com', password: 'wrongpassword' } });
  const b = await t.request('POST', '/auth/login', { body: { email: 'ghost@example.com', password: 'wrongpassword' } });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.body.message, b.body.message);
});

test('login: object-injection payload gets 400, not 500', async () => {
  const r = await t.request('POST', '/auth/login', { body: { email: 'new@example.com', password: { $gt: '' } } });
  assert.equal(r.status, 400);
  const r2 = await t.request('POST', '/auth/login', { body: { email: { $ne: null }, password: 'x' } });
  assert.equal(r2.status, 400);
});

test('existing users with older 6-character passwords can still log in (no data lockout)', async () => {
  const bcrypt = require('bcryptjs');
  const User = require('../models/User');
  await User.collection.insertOne({ name: 'Legacy', email: 'legacy@example.com', password: await bcrypt.hash('123456', 10) });
  const r = await t.request('POST', '/auth/login', { body: { email: 'legacy@example.com', password: '123456' } });
  assert.equal(r.status, 200);
});

test('GET /auth/me requires a valid token', async () => {
  const { token } = await t.register('me@example.com');
  assert.equal((await t.request('GET', '/auth/me')).status, 401);
  assert.equal((await t.request('GET', '/auth/me', { token: 'garbage' })).status, 401);
  const ok = await t.request('GET', '/auth/me', { token });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.user.email, 'me@example.com');
});

test('tokens: expired, wrong-secret and alg=none tokens are rejected', async () => {
  const { user } = await t.register('tok@example.com');
  const expired = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: -10 });
  const wrongSecret = jwt.sign({ id: user.id }, 'another-secret');
  const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ id: user.id })).toString('base64url')}.`;
  for (const token of [expired, wrongSecret, none]) {
    assert.equal((await t.request('GET', '/auth/me', { token })).status, 401);
  }
});

test('a token for a deleted user is rejected', async () => {
  const { token, user } = await t.register('gone@example.com');
  await require('../models/User').deleteOne({ _id: user.id });
  assert.equal((await t.request('GET', '/auth/me', { token })).status, 401);
});

test('JWT lifetime defaults to 1 day and is configurable via JWT_EXPIRES_IN', async () => {
  const decode = (t) => jwt.decode(t);
  const r1 = await t.register('exp1@example.com');
  const d1 = decode(r1.token);
  assert.equal(d1.exp - d1.iat, 24 * 60 * 60);

  process.env.JWT_EXPIRES_IN = '2h';
  try {
    const r2 = await t.register('exp2@example.com');
    const d2 = decode(r2.token);
    assert.equal(d2.exp - d2.iat, 2 * 60 * 60);
  } finally {
    delete process.env.JWT_EXPIRES_IN;
  }
});
