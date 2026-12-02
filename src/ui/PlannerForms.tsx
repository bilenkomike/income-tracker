import { useState } from 'react';
import type { Note, Todo } from '../domain';
import { db, newId } from '../data/db';
import { Field } from './fields';
import { FormShell } from './forms';

export function TodoForm({ entry, due: presetDue, onDone }: { entry?: Todo; due?: string; onDone: () => void }) {
  const [title, setTitle] = useState(entry?.title ?? '');
  const [due, setDue] = useState(entry?.due ?? presetDue ?? '');
  const [details, setDetails] = useState(entry?.details ?? '');
  const [done, setDone] = useState(entry?.done ?? false);
  const [error, setError] = useState<string>();

  const save = async () => {
    if (!title.trim()) return setError('Write what needs to be done.');
    await db.todos.put({
      id: entry?.id ?? newId(),
      title: title.trim(),
      due: due || undefined,
      done,
      doneAt: done ? (entry?.done ? entry.doneAt : new Date().toISOString()) : undefined,
      details: details.trim() || undefined,
      createdAt: entry?.createdAt ?? new Date().toISOString(),
    });
    onDone();
  };

  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.todos.delete(entry.id), onDone()) : undefined}>
      <Field label="To-do">
        <input autoFocus={!entry} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Send payslip to accountant" />
      </Field>
      <Field label="Due" hint="Optional. To-dos with a date show on the calendar.">
        <input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
      </Field>
      {due && (
        <button type="button" className="link-btn small" style={{ alignSelf: 'flex-start', marginTop: -8 }} onClick={() => setDue('')}>
          Remove date
        </button>
      )}
      <Field label="Details">
        <textarea rows={3} value={details} onChange={(e) => setDetails(e.target.value)} />
      </Field>
      {entry && (
        <label className="check">
          <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
          Done
        </label>
      )}
    </FormShell>
  );
}

export function NoteForm({ entry, date: presetDate, onDone }: { entry?: Note; date?: string; onDone: () => void }) {
  const [text, setText] = useState(entry?.text ?? '');
  const [date, setDate] = useState(entry?.date ?? presetDate ?? '');
  const [error, setError] = useState<string>();

  const save = async () => {
    if (!text.trim()) return setError('The note is empty.');
    const now = new Date().toISOString();
    await db.notes.put({
      id: entry?.id ?? newId(),
      text: text.trim(),
      date: date || undefined,
      createdAt: entry?.createdAt ?? now,
      updatedAt: entry && entry.text === text.trim() && (entry.date ?? '') === date ? entry.updatedAt : now,
    });
    onDone();
  };

  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.notes.delete(entry.id), onDone()) : undefined}>
      <Field label="Note">
        <textarea autoFocus={!entry} rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write anything…" />
      </Field>
      <Field label="Day" hint="Optional. A note with a day shows on the calendar.">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {date && (
        <button type="button" className="link-btn small" style={{ alignSelf: 'flex-start', marginTop: -8 }} onClick={() => setDate('')}>
          Remove day
        </button>
      )}
    </FormShell>
  );
}
