import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import api, { errorMessage } from '../api';
import { useAuth } from '../context/AuthContext';
import Board from '../components/Board';
import TaskForm from '../components/TaskForm';
import { compareByDue, isDueToday, isOverdue } from '../utils/dates';

const FETCH_LIMIT = 100;

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [total, setTotal] = useState(0); // total matching tasks on the server (may exceed what is loaded)
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState({ search: '', priority: '', sort: '-createdAt' });
  const [onlyOverdue, setOnlyOverdue] = useState(false);
  const [editing, setEditing] = useState(null); // null = closed, {} = new, task = edit
  const latestRequest = useRef(0);

  // Debounced fetch: waits 300 ms after the last keystroke before calling the API.
  // Responses that arrive out of order are ignored so an old search can't overwrite a newer one.
  const load = useCallback(async () => {
    const requestId = ++latestRequest.current;
    try {
      const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
      const { data } = await api.get('/tasks', { params: { ...params, limit: FETCH_LIMIT } });
      if (requestId !== latestRequest.current) return;
      setTasks(data.tasks);
      setTotal(data.total);
      setError('');
    } catch (err) {
      if (requestId === latestRequest.current) setError(errorMessage(err));
    } finally {
      if (requestId === latestRequest.current) setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    const t = setTimeout(load, 300);
    return () => clearTimeout(t);
  }, [load]);

  const save = async (values) => {
    if (editing?._id) {
      const { data } = await api.put(`/tasks/${editing._id}`, values);
      setTasks((ts) => ts.map((t) => (t._id === data._id ? data : t)));
    } else {
      const { data } = await api.post('/tasks', values);
      setTasks((ts) => [data, ...ts]);
      setTotal((n) => n + 1);
    }
    setEditing(null);
  };

  // Optimistic update: move the card instantly; if the server rejects it, roll back only THIS
  // task to its previous status (so other moves made in the meantime are not undone).
  const move = async (task, status) => {
    if (task.status === status) return;
    const previousStatus = task.status;
    setError('');
    setTasks((ts) => ts.map((t) => (t._id === task._id ? { ...t, status } : t)));
    try {
      await api.put(`/tasks/${task._id}`, { status });
    } catch (err) {
      setTasks((ts) => ts.map((t) => (t._id === task._id ? { ...t, status: previousStatus } : t)));
      setError(`Could not move "${task.title}": ${errorMessage(err)}`);
    }
  };

  const remove = async (task) => {
    if (!window.confirm(`Delete "${task.title}"?`)) return;
    try {
      await api.delete(`/tasks/${task._id}`);
      setTasks((ts) => ts.filter((t) => t._id !== task._id));
      setTotal((n) => Math.max(0, n - 1));
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const setFilter = (e) => setFilters({ ...filters, [e.target.name]: e.target.value });

  const now = new Date(); // one "now" per render so every card agrees on what "today" is
  const overdueCount = tasks.filter((t) => isOverdue(t, now)).length;
  const dueTodayCount = tasks.filter((t) => isDueToday(t, now)).length;
  const done = tasks.filter((t) => t.status === 'done').length;
  const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;

  // Due-date sorts are finished on the client so undated tasks always land last
  const visible = useMemo(() => {
    let list = onlyOverdue ? tasks.filter((t) => isOverdue(t)) : tasks;
    if (filters.sort === 'dueDate') list = [...list].sort(compareByDue(1));
    if (filters.sort === '-dueDate') list = [...list].sort(compareByDue(-1));
    return list;
  }, [tasks, onlyOverdue, filters.sort]);

  return (
    <div className="app">
      <header className="topbar">
        <strong className="brand">TaskFlow</strong>
        <div className="who">
          <span className="who-name">{user.name}</span>
          <button className="btn small" onClick={logout}>Sign out</button>
        </div>
      </header>

      <main className="container">
        <section className="progress" aria-label="Progress">
          <div>
            <h1>{tasks.length === 0 ? 'Your board is empty' : `${done} of ${tasks.length} tasks done`}</h1>
            <div className="bar" role="progressbar" aria-label="Completed tasks" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100">
              <span style={{ width: `${pct}%` }} />
            </div>
            {(overdueCount > 0 || dueTodayCount > 0) && (
              <div className="chips">
                {overdueCount > 0 && (
                  <button className={`chip chip-overdue ${onlyOverdue ? 'active' : ''}`} onClick={() => setOnlyOverdue((v) => !v)} aria-pressed={onlyOverdue}>
                    {overdueCount} overdue{onlyOverdue ? ' (showing only)' : ''}
                  </button>
                )}
                {dueTodayCount > 0 && <span className="chip chip-today">{dueTodayCount} due today</span>}
              </div>
            )}
          </div>
          <button className="btn primary" onClick={() => setEditing({})}>Add task</button>
        </section>

        <section className="filters" aria-label="Filters">
          <input name="search" type="search" placeholder="Search by title" aria-label="Search by title" value={filters.search} onChange={setFilter} maxLength={100} />
          <select name="priority" value={filters.priority} onChange={setFilter} aria-label="Priority">
            <option value="">All priorities</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select name="sort" value={filters.sort} onChange={setFilter} aria-label="Sort">
            <option value="-createdAt">Newest first</option>
            <option value="createdAt">Oldest first</option>
            <option value="dueDate">Due date: soonest</option>
            <option value="-dueDate">Due date: latest</option>
          </select>
        </section>

        {error && <div className="alert" role="alert">{error}</div>}
        {total > tasks.length && (
          <div className="notice" role="status">Showing the first {tasks.length} of {total} matching tasks. Use search or filters to narrow the list.</div>
        )}

        {loading ? (
          <p className="center-note">Loading tasks…</p>
        ) : (
          <Board tasks={visible} now={now} onMove={move} onEdit={setEditing} onDelete={remove} />
        )}
      </main>

      {editing && <TaskForm task={editing._id ? editing : null} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}
