import test from 'node:test';
import assert from 'node:assert/strict';
import { todayISO, dueISO, daysUntil, getDueInfo, isOverdue, isDueToday, compareByDue } from './dates.js';

// Local-time "now" (month is 0-based): 3 Dec 2026, 23:30 local, whatever TZ the tests run in
const now = new Date(2026, 11, 3, 23, 30);
const task = (dueDate, status = 'todo') => ({ dueDate, status });

test('todayISO uses the local calendar day', () => {
  assert.equal(todayISO(now), '2026-12-03');
  assert.equal(todayISO(new Date(2026, 0, 5, 0, 5)), '2026-01-05');
});

test('dueISO extracts the calendar date and rejects junk', () => {
  assert.equal(dueISO('2026-12-25T00:00:00.000Z'), '2026-12-25');
  assert.equal(dueISO(null), null);
  assert.equal(dueISO('garbage'), null);
});

test('due today is NOT overdue and yesterday IS overdue (timezone-safe)', () => {
  assert.equal(isOverdue(task('2026-12-03T00:00:00.000Z'), now), false);
  assert.equal(isDueToday(task('2026-12-03T00:00:00.000Z'), now), true);
  assert.equal(isOverdue(task('2026-12-02T00:00:00.000Z'), now), true);
  assert.equal(isOverdue(task('2026-12-04T00:00:00.000Z'), now), false);
});

test('done tasks and tasks without a date are never overdue', () => {
  assert.equal(isOverdue(task('2020-01-01T00:00:00.000Z', 'done'), now), false);
  assert.equal(isOverdue(task(null), now), false);
  assert.equal(getDueInfo(task(null), now), null);
});

test('daysUntil counts whole days across month/year boundaries', () => {
  assert.equal(daysUntil('2026-12-31', now), 28);
  assert.equal(daysUntil('2027-01-01', now), 29);
  assert.equal(daysUntil('2026-11-30', now), -3);
});

test('getDueInfo labels', () => {
  assert.deepEqual(getDueInfo(task('2026-12-01'), now), { tone: 'overdue', text: 'Overdue by 2 days' });
  assert.equal(getDueInfo(task('2026-12-02'), now).text, 'Overdue by 1 day');
  assert.equal(getDueInfo(task('2026-12-03'), now).text, 'Due today');
  assert.equal(getDueInfo(task('2026-12-04'), now).text, 'Due tomorrow');
  assert.equal(getDueInfo(task('2026-12-06'), now).text, 'Due in 3 days');
  assert.equal(getDueInfo(task('2026-12-20'), now).tone, 'normal');
  assert.equal(getDueInfo(task('2026-12-01', 'done'), now).tone, 'done');
});

test('compareByDue puts undated tasks last in both directions', () => {
  const list = [{ id: 'none' }, { id: 'late', dueDate: '2027-02-01' }, { id: 'soon', dueDate: '2027-01-01' }];
  assert.deepEqual([...list].sort(compareByDue(1)).map((t) => t.id), ['soon', 'late', 'none']);
  assert.deepEqual([...list].sort(compareByDue(-1)).map((t) => t.id), ['late', 'soon', 'none']);
});
