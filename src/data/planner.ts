import type { Todo } from '../domain';
import { db } from './db';

export async function toggleTodo(t: Todo) {
  await db.todos.update(t.id, t.done ? { done: false, doneAt: undefined } : { done: true, doneAt: new Date().toISOString() });
}
