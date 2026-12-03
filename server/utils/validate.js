// Small, dependency-free validators. Each returns { value } on success or { error } on failure,
// so controllers can respond with a clear 400 instead of leaking Mongoose cast errors.
const STATUSES = ['todo', 'in-progress', 'done'];
const PRIORITIES = ['low', 'medium', 'high'];
const SORTS = ['createdAt', '-createdAt', 'dueDate', '-dueDate'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN = 8;
const PASSWORD_MAX = 72; // bcrypt ignores anything beyond 72 bytes

const isString = (v) => typeof v === 'string';

function validateRegistration(body = {}) {
  const { name, email, password } = body;
  if (!isString(name) || !name.trim()) return { error: 'Name is required' };
  if (name.trim().length > 60) return { error: 'Name must be 60 characters or fewer' };
  if (!isString(email) || !EMAIL_RE.test(email.trim()) || email.length > 254) {
    return { error: 'Enter a valid email address' };
  }
  if (!isString(password) || password.length < PASSWORD_MIN) {
    return { error: `Password must be at least ${PASSWORD_MIN} characters` };
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX) {
    return { error: `Password must be at most ${PASSWORD_MAX} bytes` };
  }
  return { value: { name: name.trim(), email: email.trim().toLowerCase(), password } };
}

function validateLogin(body = {}) {
  const { email, password } = body;
  // Strict type checks: object payloads such as {"$gt": ""} are rejected here.
  if (!isString(email) || !isString(password) || !email.trim() || !password) {
    return { error: 'Email and password are required' };
  }
  if (email.length > 254 || Buffer.byteLength(password, 'utf8') > 1024) {
    return { error: 'Invalid email or password' };
  }
  return { value: { email: email.trim().toLowerCase(), password } };
}

// partial=true for updates: only validate fields that are present.
function validateTaskInput(body = {}, { partial = false } = {}) {
  const out = {};

  if ('title' in body || !partial) {
    if (!isString(body.title) || !body.title.trim()) return { error: 'Title is required' };
    if (body.title.trim().length > 120) return { error: 'Title must be 120 characters or fewer' };
    out.title = body.title.trim();
  }
  if ('description' in body) {
    if (body.description !== null && !isString(body.description)) return { error: 'Description must be text' };
    const d = (body.description || '').trim();
    if (d.length > 1000) return { error: 'Description must be 1000 characters or fewer' };
    out.description = d;
  }
  if ('status' in body) {
    if (!STATUSES.includes(body.status)) return { error: `Status must be one of: ${STATUSES.join(', ')}` };
    out.status = body.status;
  }
  if ('priority' in body) {
    if (!PRIORITIES.includes(body.priority)) return { error: `Priority must be one of: ${PRIORITIES.join(', ')}` };
    out.priority = body.priority;
  }
  if ('dueDate' in body) {
    if (body.dueDate === null || body.dueDate === '') {
      out.dueDate = null;
    } else {
      const date = isString(body.dueDate) ? new Date(body.dueDate) : null;
      if (!date || Number.isNaN(date.getTime())) return { error: 'Due date must be a valid date (YYYY-MM-DD)' };
      out.dueDate = date;
    }
  }

  if (partial && Object.keys(out).length === 0) return { error: 'No valid fields to update' };
  return { value: out };
}

function validateTaskQuery(query = {}) {
  const { status, priority, search, sort } = query;
  if (status !== undefined && status !== '' && !STATUSES.includes(status)) return { error: 'Invalid status filter' };
  if (priority !== undefined && priority !== '' && !PRIORITIES.includes(priority)) return { error: 'Invalid priority filter' };
  if (sort !== undefined && sort !== '' && !SORTS.includes(sort)) return { error: 'Invalid sort option' };
  if (search !== undefined && (!isString(search) || search.length > 100)) return { error: 'Invalid search text' };
  return { value: {} };
}

module.exports = {
  STATUSES, PRIORITIES, SORTS, PASSWORD_MIN, PASSWORD_MAX,
  validateRegistration, validateLogin, validateTaskInput, validateTaskQuery,
};
