// Due dates are calendar dates ("the 25th"), not moments in time. The API stores them as UTC
// midnight, so we read the YYYY-MM-DD part directly and compare against the user's LOCAL
// calendar day. Going through `new Date(...)` and local getters would shift the day by one
// for users west of UTC.
const pad = (n) => String(n).padStart(2, '0');
const DAY_MS = 86400000;

export function todayISO(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// "2026-12-25T00:00:00.000Z" -> "2026-12-25"  (null when missing/invalid)
export function dueISO(dueDate) {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(String(dueDate || ''));
  return m ? m[1] : null;
}

const toUTC = (iso) => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

// Whole days from today until the due date (negative = overdue)
export function daysUntil(dueDate, now = new Date()) {
  const due = dueISO(dueDate);
  if (!due) return null;
  return Math.round((toUTC(due) - toUTC(todayISO(now))) / DAY_MS);
}

export function formatDate(dueDate) {
  const due = dueISO(dueDate);
  if (!due) return '';
  return new Date(toUTC(due)).toLocaleDateString(undefined, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
}

export const isOverdue = (task, now = new Date()) => task.status !== 'done' && daysUntil(task.dueDate, now) < 0 && !!dueISO(task.dueDate);
export const isDueToday = (task, now = new Date()) => task.status !== 'done' && daysUntil(task.dueDate, now) === 0;

// Label + tone used by the task card: 'overdue' | 'today' | 'soon' | 'normal' | 'done'
export function getDueInfo(task, now = new Date()) {
  const days = daysUntil(task.dueDate, now);
  if (days === null) return null;
  if (task.status === 'done') return { tone: 'done', text: `Due ${formatDate(task.dueDate)}` };
  if (days < 0) return { tone: 'overdue', text: `Overdue by ${-days} day${days === -1 ? '' : 's'}` };
  if (days === 0) return { tone: 'today', text: 'Due today' };
  if (days === 1) return { tone: 'soon', text: 'Due tomorrow' };
  if (days <= 3) return { tone: 'soon', text: `Due in ${days} days` };
  return { tone: 'normal', text: `Due ${formatDate(task.dueDate)}` };
}

// Sort helper: tasks without a due date always go last, in either direction.
export function compareByDue(direction = 1) {
  return (a, b) => {
    const da = dueISO(a.dueDate);
    const db = dueISO(b.dueDate);
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da < db ? -direction : da > db ? direction : 0;
  };
}
