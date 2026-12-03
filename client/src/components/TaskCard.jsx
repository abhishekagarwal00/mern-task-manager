import { getDueInfo } from '../utils/dates';

const STATUS_ORDER = ['todo', 'in-progress', 'done'];
const LABEL = { todo: 'To do', 'in-progress': 'In progress', done: 'Done' };
const FORWARD = { todo: 'Start', 'in-progress': 'Mark done' };

export default function TaskCard({ task, now, dragging, onMove, onEdit, onDelete, onDragStart, onDragEnd }) {
  const due = getDueInfo(task, now);
  const idx = STATUS_ORDER.indexOf(task.status);
  const prev = STATUS_ORDER[idx - 1];
  const next = STATUS_ORDER[idx + 1];

  return (
    <article
      className={`card p-${task.priority} ${due?.tone === 'overdue' ? 'is-overdue' : ''} ${dragging ? 'dragging' : ''}`}
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData('text/plain', task._id);
        e.dataTransfer.effectAllowed = 'move';
        onDragStart(task);
      }}
      onDragEnd={onDragEnd}
    >
      <div className="card-top">
        <h3>{task.title}</h3>
        <span className={`tag tag-${task.priority}`}>{task.priority}</span>
      </div>
      {task.description && <p className="desc">{task.description}</p>}
      {due && <p className={`due due-${due.tone}`}>{due.text}</p>}
      <div className="card-actions">
        {next && (
          <button className="btn small primary" onClick={() => onMove(task, next)} aria-label={`${FORWARD[task.status]}: move "${task.title}" to ${LABEL[next]}`}>
            {FORWARD[task.status]}
          </button>
        )}
        {prev && (
          <button className="btn small" onClick={() => onMove(task, prev)} aria-label={`Move "${task.title}" back to ${LABEL[prev]}`}>
            Back
          </button>
        )}
        <button className="btn small" onClick={() => onEdit(task)} aria-label={`Edit "${task.title}"`}>Edit</button>
        <button className="btn small danger" onClick={() => onDelete(task)} aria-label={`Delete "${task.title}"`}>Delete</button>
      </div>
    </article>
  );
}
