// Shared test helpers. Integration tests need a real MongoDB; point MONGO_URI_TEST at one
// (default: local). Each test file uses its own database, and the database name must contain
// "test" so these helpers can never wipe a real database by accident.
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-test-secret-test-secret-123';

const mongoose = require('mongoose');
const createApp = require('../app');

const BASE_URI = process.env.MONGO_URI_TEST || 'mongodb://127.0.0.1:27017';

async function startServer(name, appOptions) {
  const dbName = `taskflow_test_${name}`;
  if (!dbName.includes('test')) throw new Error('Refusing to use a non-test database');
  await mongoose.connect(BASE_URI, { dbName, serverSelectionTimeoutMS: 5000 });
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((m) => m.init())); // build indexes (unique email)

  const server = await new Promise((resolve) => {
    const s = createApp(appOptions).listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function request(method, path, { token, body, headers = {}, raw } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: {
        ...(body !== undefined && !raw ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    let json = null;
    try { json = await res.json(); } catch { /* non-JSON body */ }
    return { status: res.status, body: json, headers: res.headers };
  }

  async function register(email = 'user@example.com', name = 'Test User', password = 'password123') {
    const r = await request('POST', '/auth/register', { body: { name, email, password } });
    return { token: r.body?.token, user: r.body?.user, res: r };
  }

  async function stop() {
    await new Promise((r) => server.close(r));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  }

  return { request, register, stop, base };
}

module.exports = { startServer };
