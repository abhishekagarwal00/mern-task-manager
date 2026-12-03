const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv } = require('../config/env');

test('env: requires MONGO_URI and JWT_SECRET', () => {
  assert.throws(() => validateEnv({}), /MONGO_URI is not set[\s\S]*JWT_SECRET is not set/);
});
test('env: production requires a 32+ character JWT_SECRET', () => {
  assert.throws(() => validateEnv({ NODE_ENV: 'production', MONGO_URI: 'x', JWT_SECRET: 'short' }), /at least 32/);
  assert.doesNotThrow(() => validateEnv({ NODE_ENV: 'production', MONGO_URI: 'x', JWT_SECRET: 'a'.repeat(32) }));
});
test('env: short secrets are tolerated outside production', () => {
  assert.doesNotThrow(() => validateEnv({ NODE_ENV: 'development', MONGO_URI: 'x', JWT_SECRET: 'dev' }));
});
