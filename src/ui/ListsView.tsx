import { useState, type FormEvent } from 'react';
import { sortTodos, todayIso, type Note, type Planner, type Todo } from '../domain';
import type { Editing } from './forms';
import { formatDate } from './hooks';
import { addTodo, toggleTodo } from '../data/planner';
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
        {t.done ? '✓' : ''}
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
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const sorted = sortTodos(todos);
  const open = sorted.filter((t) => !t.done);
  const done = sorted.filter((t) => t.done);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await addTodo(title, due);
    setTitle('');
    setDue('');
  };

  const clearDone = async () => {
    if (window.confirm(`Delete ${done.length} done ${done.length === 1 ? 'to-do' : 'to-dos'}?`)) await db.todos.bulkDelete(done.map((t) => t.id));
  };

  return (
    <>
      <form className="card quick-add" onSubmit={add}>
        <input aria-label="New to-do" placeholder="Add a to-do…" value={title} onChange={(e) => setTitle(e.target.value)} />
        <div className="quick-add-row">
          <input type="date" aria-label="Due date (optional)" value={due} onChange={(e) => setDue(e.target.value)} />
          <button className="btn primary" type="submit" disabled={!title.trim()}>
            Add
          </button>
        </div>
      </form>

      {open.length === 0 ? (
        <p className="empty muted">{done.length ? 'All done.' : 'No to-dos yet. Add one above; give it a date to see it on the calendar.'}</p>
      ) : (
        <ul className="entries todo-list">
          {open.map((t) => (
            <TodoRow key={t.id} t={t} onEdit={onEdit} today={today} />
          ))}
        </ul>
      )}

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
      <div className="notes-bar">
        {notes.length > 3 && <input className="search" type="search" placeholder="Search notes" aria-label="Search notes" value={q} onChange={(e) => setQ(e.target.value)} />}
        <button className="btn primary" onClick={() => onEdit({ kind: 'note' })}>
          New note
        </button>
      </div>
      {notes.length === 0 ? (
        <p className="empty muted">No notes yet. Notes with a day also show on the calendar.</p>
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
