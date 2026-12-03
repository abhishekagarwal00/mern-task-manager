const test = require('node:test');
const assert = require('node:assert/strict');
const v = require('../utils/validate');

test('registration: accepts valid input and normalises email/name', () => {
  const r = v.validateRegistration({ name: '  Ada ', email: ' ADA@Example.COM ', password: 'longenough1' });
  assert.deepEqual(r.value, { name: 'Ada', email: 'ada@example.com', password: 'longenough1' });
});

test('registration: rejects short, long, non-string and malformed values', () => {
  assert.match(v.validateRegistration({ name: 'A', email: 'a@b.co', password: 'short' }).error, /at least 8/);
  assert.match(v.validateRegistration({ name: 'A', email: 'a@b.co', password: 'x'.repeat(73) }).error, /at most 72/);
  assert.match(v.validateRegistration({ name: 'A', email: 'nope', password: 'password123' }).error, /valid email/);
  assert.match(v.validateRegistration({ name: { a: 1 }, email: 'a@b.co', password: 'password123' }).error, /Name is required/);
  assert.ok(v.validateRegistration({}).error);
  assert.ok(v.validateRegistration(undefined).error);
});

test('login: object payloads (NoSQL-style) are rejected', () => {
  assert.ok(v.validateLogin({ email: 'a@b.co', password: { $gt: '' } }).error);
  assert.ok(v.validateLogin({ email: { $ne: null }, password: 'x' }).error);
  assert.ok(v.validateLogin({ email: 'a@b.co' }).error);
  assert.equal(v.validateLogin({ email: ' A@B.co ', password: 'x' }).value.email, 'a@b.co');
});

test('task input: create requires title; update is partial', () => {
  assert.match(v.validateTaskInput({}).error, /Title is required/);
  assert.match(v.validateTaskInput({ title: '   ' }).error, /Title is required/);
  assert.match(v.validateTaskInput({ title: 'x'.repeat(121) }).error, /120/);
  assert.match(v.validateTaskInput({}, { partial: true }).error, /No valid fields/);
  assert.deepEqual(v.validateTaskInput({ status: 'done' }, { partial: true }).value, { status: 'done' });
});

test('task input: rejects bad enums, bad dates; ignores unknown fields', () => {
  assert.ok(v.validateTaskInput({ title: 't', status: 'bogus' }).error);
  assert.ok(v.validateTaskInput({ title: 't', priority: 'urgent' }).error);
  assert.match(v.validateTaskInput({ title: 't', dueDate: 'nope' }).error, /valid date/);
  assert.match(v.validateTaskInput({ title: 't', dueDate: 12345 }).error, /valid date/);
  const r = v.validateTaskInput({ title: 't', dueDate: '', user: 'attacker', _id: 'x' });
  assert.deepEqual(r.value, { title: 't', dueDate: null });
});

test('task query: validates filters and sort', () => {
  assert.ok(v.validateTaskQuery({ status: 'bogus' }).error);
  assert.ok(v.validateTaskQuery({ sort: 'password' }).error);
  assert.ok(v.validateTaskQuery({ search: ['a', 'b'] }).error);
  assert.ok(!v.validateTaskQuery({ status: 'todo', priority: 'high', sort: '-dueDate', search: 'x' }).error);
  assert.ok(!v.validateTaskQuery({}).error);
});
