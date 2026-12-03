const test = require('node:test');
const assert = require('node:assert/strict');
const { startServer } = require('./helpers');

let t, alice, bob;
test.before(async () => {
  t = await startServer('tasks');
  alice = (await t.register('alice@example.com', 'Alice')).token;
  bob = (await t.register('bob@example.com', 'Bob')).token;
});
test.after(async () => { await t.stop(); });

const create = (token, body) => t.request('POST', '/tasks', { token, body });

test('all task routes require authentication', async () => {
  for (const [m, p] of [['GET', '/tasks'], ['POST', '/tasks'], ['GET', '/tasks/stats'], ['PUT', '/tasks/507f1f77bcf86cd799439011'], ['DELETE', '/tasks/507f1f77bcf86cd799439011']]) {
    assert.equal((await t.request(m, p, m === 'GET' ? {} : { body: {} })).status, 401, `${m} ${p}`);
  }
});

test('create: defaults, trimming and dueDate', async () => {
  const r = await create(alice, { title: '  Write tests ', dueDate: '2026-12-25' });
  assert.equal(r.status, 201);
  assert.equal(r.body.title, 'Write tests');
  assert.equal(r.body.status, 'todo');
  assert.equal(r.body.priority, 'medium');
  assert.equal(r.body.dueDate.slice(0, 10), '2026-12-25');
});

test('create: validation errors return 400 with a readable message', async () => {
  for (const body of [{}, { title: '' }, { title: 'x'.repeat(121) }, { title: 't', status: 'bogus' }, { title: 't', priority: 'urgent' }, { title: 't', dueDate: 'nope' }, { title: { a: 1 } }]) {
    const r = await create(alice, body);
    assert.equal(r.status, 400, JSON.stringify(body));
    assert.equal(/Cast to|at path/.test(r.body.message), false, 'must not leak Mongoose internals');
  }
});

test('mass assignment: client cannot set owner or _id', async () => {
  const bobId = (await t.request('GET', '/auth/me', { token: bob })).body.user.id;
  const r = await create(alice, { title: 'mine', user: bobId, _id: '507f1f77bcf86cd799439011' });
  assert.equal(r.status, 201);
  const list = await t.request('GET', '/tasks', { token: bob });
  assert.equal(list.body.tasks.some((x) => x._id === r.body._id), false);
  assert.notEqual(r.body._id, '507f1f77bcf86cd799439011');
});

test('list: only returns the caller\'s tasks', async () => {
  await create(bob, { title: 'Bob private task' });
  const a = await t.request('GET', '/tasks', { token: alice });
  assert.equal(a.status, 200);
  assert.ok(a.body.tasks.length >= 2);
  assert.equal(a.body.tasks.some((x) => x.title === 'Bob private task'), false);
});

test('authorization: cannot update or delete another user\'s task (404)', async () => {
  const bobTask = (await create(bob, { title: 'Bob only' })).body;
  assert.equal((await t.request('PUT', `/tasks/${bobTask._id}`, { token: alice, body: { title: 'hacked' } })).status, 404);
  assert.equal((await t.request('DELETE', `/tasks/${bobTask._id}`, { token: alice })).status, 404);
  const still = await t.request('GET', '/tasks?search=Bob only', { token: bob });
  assert.equal(still.body.tasks[0].title, 'Bob only');
});

test('update: partial update, status change, clearing the due date', async () => {
  const task = (await create(alice, { title: 'Move me', dueDate: '2026-12-01', priority: 'high' })).body;
  const moved = await t.request('PUT', `/tasks/${task._id}`, { token: alice, body: { status: 'in-progress' } });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.status, 'in-progress');
  assert.equal(moved.body.priority, 'high', 'untouched fields are preserved');
  const cleared = await t.request('PUT', `/tasks/${task._id}`, { token: alice, body: { dueDate: null } });
  assert.equal(cleared.body.dueDate, null);
});

test('update: rejects invalid status, empty body and bad ids', async () => {
  const task = (await create(alice, { title: 'Validate me' })).body;
  assert.equal((await t.request('PUT', `/tasks/${task._id}`, { token: alice, body: { status: 'bogus' } })).status, 400);
  assert.equal((await t.request('PUT', `/tasks/${task._id}`, { token: alice, body: {} })).status, 400);
  assert.equal((await t.request('PUT', '/tasks/not-an-id', { token: alice, body: { title: 'x' } })).status, 400);
  assert.equal((await t.request('DELETE', '/tasks/not-an-id', { token: alice })).status, 400);
  assert.equal((await t.request('PUT', '/tasks/507f1f77bcf86cd799439011', { token: alice, body: { title: 'x' } })).status, 404);
});

test('delete removes the task', async () => {
  const task = (await create(alice, { title: 'Delete me' })).body;
  assert.equal((await t.request('DELETE', `/tasks/${task._id}`, { token: alice })).status, 200);
  assert.equal((await t.request('DELETE', `/tasks/${task._id}`, { token: alice })).status, 404);
});

test('filters: status, priority and escaped search', async () => {
  const u = (await t.register('filters@example.com')).token;
  await create(u, { title: 'Alpha (1)', priority: 'high' });
  await create(u, { title: 'Beta', priority: 'low', status: 'done' });
  assert.equal((await t.request('GET', '/tasks?status=done', { token: u })).body.tasks.length, 1);
  assert.equal((await t.request('GET', '/tasks?priority=high', { token: u })).body.tasks[0].title, 'Alpha (1)');
  assert.equal((await t.request('GET', '/tasks?search=alpha%20(', { token: u })).body.tasks.length, 1, 'regex chars are escaped');
  assert.equal((await t.request('GET', '/tasks?search=.*', { token: u })).body.tasks.length, 0, '".*" is literal, not a wildcard');
});

test('filters: invalid values return 400 instead of silently matching nothing', async () => {
  assert.equal((await t.request('GET', '/tasks?status=bogus', { token: alice })).status, 400);
  assert.equal((await t.request('GET', '/tasks?sort=password', { token: alice })).status, 400);
});

test('pagination and stats', async () => {
  const u = (await t.register('pages@example.com')).token;
  for (let i = 0; i < 5; i++) await create(u, { title: `Task ${i}`, status: i < 2 ? 'done' : 'todo' });
  const p = await t.request('GET', '/tasks?limit=2&page=2', { token: u });
  assert.equal(p.body.tasks.length, 2);
  assert.equal(p.body.total, 5);
  assert.equal(p.body.pages, 3);
  const s = await t.request('GET', '/tasks/stats', { token: u });
  assert.deepEqual(s.body, { todo: 3, 'in-progress': 0, done: 2 });
});

test('sort by dueDate ascending/descending', async () => {
  const u = (await t.register('sort@example.com')).token;
  await create(u, { title: 'later', dueDate: '2027-02-01' });
  await create(u, { title: 'sooner', dueDate: '2027-01-01' });
  assert.equal((await t.request('GET', '/tasks?sort=dueDate', { token: u })).body.tasks[0].title, 'sooner');
  assert.equal((await t.request('GET', '/tasks?sort=-dueDate', { token: u })).body.tasks[0].title, 'later');
});
