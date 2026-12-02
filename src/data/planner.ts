import type { Todo } from '../domain';
import { db, newId } from './db';

export async function toggleTodo(t: Todo) {
  await db.todos.update(t.id, t.done ? { done: false, doneAt: undefined } : { done: true, doneAt: new Date().toISOString() });
}

export async function addTodo(title: string, due?: string) {
  await db.todos.add({ id: newId(), title: title.trim(), due: due || undefined, done: false, createdAt: new Date().toISOString() });
}
