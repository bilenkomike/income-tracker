import { useState } from 'react';
import { sortTodos, todayIso, type Note, type Planner, type Todo } from '../domain';
import { Icon } from './bits';
import type { Editing } from './forms';
import { formatDate } from './hooks';
import { toggleTodo } from '../data/planner';
import { db } from '../data/db';

export type ListsTab = 'todo' | 'notes';

function dueLabel(t: Todo, today: string) {
  if (!t.due) return undefined;
  if (t.due === today) return { text: 'Today', cls: 'tag due-today' };
  if (t.due < today && !t.done) return { text: `Overdue · ${formatDate(t.due)}`, cls: 'tag overdue' };
  return { text: formatDate(t.due), cls: 'tag' };
}

function TodoRow({ t, onEdit, today }: { t: Todo; onEdit: (e: Editing) => void; today: string }) {
  const due = dueLabel(t, today);
  return (
    <li className="todo-line">
      <button className={`todo-check${t.done ? ' done' : ''}`} aria-label={t.done ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`} onClick={() => toggleTodo(t)}>
        {t.done && <Icon name="check" size={16} />}
      </button>
      <button className={`todo-main${t.done ? ' done-text' : ''}`} onClick={() => onEdit({ kind: 'todo', entry: t })}>
        <span>{t.title}</span>
        {(due || t.details) && (
          <span className="small muted todo-sub">
            {due && <span className={due.cls}>{due.text}</span>}
            {t.details && <span className="todo-details">{t.details}</span>}
          </span>
        )}
      </button>
    </li>
  );
}

function TodoList({ todos, onEdit }: { todos: Todo[]; onEdit: (e: Editing) => void }) {
  const today = todayIso();
  const sorted = sortTodos(todos);
  const open = sorted.filter((t) => !t.done);
  const done = sorted.filter((t) => t.done);

  const groups = [
    { title: 'Overdue', todos: open.filter((t) => t.due && t.due < today) },
    { title: 'Today', todos: open.filter((t) => t.due === today) },
    { title: 'Coming up', todos: open.filter((t) => t.due && t.due > today) },
    { title: 'No date', todos: open.filter((t) => !t.due) },
  ].filter((g) => g.todos.length > 0);

  const clearDone = async () => {
    if (window.confirm(`Delete ${done.length} done ${done.length === 1 ? 'to-do' : 'to-dos'}?`)) await db.todos.bulkDelete(done.map((t) => t.id));
  };

  return (
    <>
      {open.length === 0 && (
        <p className="empty muted">{done.length ? 'All done.' : 'No to-dos yet. Tap + to add one; give it a date to see it on the calendar.'}</p>
      )}
      {groups.map((g) => (
        <section key={g.title} className="day-group">
          <h3>{g.title}</h3>
          <ul className="entries todo-list">
            {g.todos.map((t) => (
              <TodoRow key={t.id} t={t} onEdit={onEdit} today={today} />
            ))}
          </ul>
        </section>
      ))}

      {done.length > 0 && (
        <details className="done-section">
          <summary className="section-title muted">Done ({done.length})</summary>
          <ul className="entries todo-list">
            {done.map((t) => (
              <TodoRow key={t.id} t={t} onEdit={onEdit} today={today} />
            ))}
          </ul>
          <button className="link-btn small" style={{ marginTop: 6 }} onClick={clearDone}>
            Delete done to-dos
          </button>
        </details>
      )}
    </>
  );
}

function NoteList({ notes, onEdit }: { notes: Note[]; onEdit: (e: Editing) => void }) {
  const [q, setQ] = useState('');
  const shown = [...notes]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter((n) => !q.trim() || n.text.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      {notes.length > 3 && <input className="search" type="search" placeholder="Search notes" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />}
      {notes.length === 0 ? (
        <p className="empty muted">No notes yet. Tap + to write one. Notes with a day also show on the calendar.</p>
      ) : shown.length === 0 ? (
        <p className="empty muted">No notes match “{q}”.</p>
      ) : (
        <ul className="note-list">
          {shown.map((n) => (
            <li key={n.id}>
              <button className="card note-card" onClick={() => onEdit({ kind: 'note', entry: n })}>
                <span className="note-text">{n.text}</span>
                <span className="small muted">
                  {n.date && <span className="tag">{formatDate(n.date)}</span>} edited {new Date(n.updatedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export function ListsView({
  planner,
  onEdit,
  tab,
  setTab,
}: {
  planner: Planner;
  onEdit: (e: Editing) => void;
  tab: ListsTab;
  setTab: (t: ListsTab) => void;
}) {
  const openCount = planner.todos.filter((t) => !t.done).length;
  return (
    <div className="view">
      <header className="view-head">
        <h1>{tab === 'todo' ? 'To-do' : 'Notes'}</h1>
        <button className="round-btn primary" aria-label={tab === 'todo' ? 'Add a to-do' : 'New note'} onClick={() => onEdit({ kind: tab === 'todo' ? 'todo' : 'note' })}>
          <Icon name="plus" />
        </button>
      </header>
      <div className="segmented two" role="tablist">
        <button role="tab" aria-selected={tab === 'todo'} onClick={() => setTab('todo')}>
          To-do{openCount > 0 && ` (${openCount})`}
        </button>
        <button role="tab" aria-selected={tab === 'notes'} onClick={() => setTab('notes')}>
          Notes{planner.notes.length > 0 && ` (${planner.notes.length})`}
        </button>
      </div>
      {tab === 'todo' ? <TodoList todos={planner.todos} onEdit={onEdit} /> : <NoteList notes={planner.notes} onEdit={onEdit} />}
    </div>
  );
}
