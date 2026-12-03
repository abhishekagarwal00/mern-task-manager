import { useState } from 'react';
import TaskCard from './TaskCard';

const COLUMNS = [
  { key: 'todo', label: 'To do' },
  { key: 'in-progress', label: 'In progress' },
  { key: 'done', label: 'Done' },
];

// Three-column kanban board. Cards can be dragged between columns (native HTML5 drag and drop,
// no library) and every card also has Start / Back buttons, which work with keyboard and touch.
export default function Board({ tasks, now, onMove, onEdit, onDelete }) {
  const [dragged, setDragged] = useState(null); // task being dragged
  const [overColumn, setOverColumn] = useState(null);

  const drop = (e, status) => {
    e.preventDefault();
    const id = e.dataTransfer.getData('text/plain') || dragged?._id;
    const task = tasks.find((t) => t._id === id);
    setOverColumn(null);
    setDragged(null);
    if (task && task.status !== status) onMove(task, status);
  };

  return (
    <div className="board">
      {COLUMNS.map((col) => {
        const items = tasks.filter((t) => t.status === col.key);
        const isTarget = dragged && overColumn === col.key && dragged.status !== col.key;
        return (
          <section
            key={col.key}
            className={`column ${isTarget ? 'drop-target' : ''}`}
            aria-label={col.label}
            onDragOver={(e) => {
              if (!dragged) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (overColumn !== col.key) setOverColumn(col.key);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setOverColumn(null);
            }}
            onDrop={(e) => drop(e, col.key)}
          >
            <h2>
              {col.label} <span className="count">{items.length}</span>
            </h2>
            {items.length === 0 && (
              <p className="empty">
                {dragged ? 'Drop here' : col.key === 'todo' ? 'Nothing waiting. Add a task to get started.' : 'No tasks here yet.'}
              </p>
            )}
            {items.map((t) => (
              <TaskCard
                key={t._id}
                task={t}
                now={now}
                dragging={dragged?._id === t._id}
                onMove={onMove}
                onEdit={onEdit}
                onDelete={onDelete}
                onDragStart={setDragged}
                onDragEnd={() => {
                  setDragged(null);
                  setOverColumn(null);
                }}
              />
            ))}
          </section>
        );
      })}
    </div>
  );
}
