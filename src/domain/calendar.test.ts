import { describe, expect, it } from 'vitest';
import { calendarMonth, isEmptyDay, monthGrid, sortTodos } from './calendar';
import { money } from './money';
import type { Ledger, Planner, Todo } from './types';

const todo = (id: string, extra: Partial<Todo> = {}): Todo => ({ id, title: id, done: false, createdAt: `2026-12-01T10:00:0${id.length}Z`, ...extra });

describe('calendar', () => {
  it('lays out December 2026 with Monday first', () => {
    const weeks = monthGrid('2026-12');
    // 1 December 2026 is a Tuesday.
    expect(weeks[0]).toEqual([undefined, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weeks[weeks.length - 1]).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', undefined, undefined, undefined]);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
  });

  it('puts shifts, expected pay, money, to-dos and notes on their days', () => {
    const ledger: Ledger = {
      workplaces: [{ id: 'w', name: 'Cafe', hourlyRate: money(10) }],
      shifts: [
        { id: 's1', workplaceId: 'w', date: '2026-11-20', hours: 8, hourlyRate: money(10), cardTips: money(0), cashTips: money(0) },
        { id: 's2', workplaceId: 'w', date: '2026-12-03', hours: 6, hourlyRate: money(10), cardTips: money(4), cashTips: money(0) },
      ],
      income: [{ id: 'i', date: '2026-12-05', amount: money(50) }],
      expenses: [{ id: 'e', date: '2026-12-05', amount: money(9), category: 'Food' }],
      balances: [],
    };
    const planner: Planner = {
      todos: [todo('call bank', { due: '2026-12-10' }), todo('no date')],
      notes: [
        { id: 'n', text: 'Ask for Saturday off', date: '2026-12-03', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' },
        { id: 'n2', text: 'Loose note', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z' },
      ],
    };
    const days = calendarMonth(ledger, planner, '2026-12');
    expect(days.size).toBe(31);
    expect(days.get('2026-12-03')!.shifts.map((s) => s.id)).toEqual(['s2']);
    expect(days.get('2026-12-03')!.notes.map((n) => n.id)).toEqual(['n']);
    // November's hours are expected on the default pay day, 10 December.
    expect(days.get('2026-12-10')!.payExpected).toHaveLength(1);
    expect(days.get('2026-12-10')!.payExpected[0].shifts.map((s) => s.id)).toEqual(['s1']);
    expect(days.get('2026-12-10')!.todos.map((t) => t.id)).toEqual(['call bank']);
    expect(days.get('2026-12-05')!.income).toHaveLength(1);
    expect(days.get('2026-12-05')!.expenses).toHaveLength(1);
    expect(isEmptyDay(days.get('2026-12-04')!)).toBe(true);
    // The November shift is not in December's days.
    expect([...days.values()].flatMap((d) => d.shifts)).toHaveLength(1);
  });

  it('sorts open to-dos by due date, undated after, done last', () => {
    const sorted = sortTodos([
      todo('done-old', { done: true, doneAt: '2026-12-01T00:00:00Z' }),
      todo('undated'),
      todo('later', { due: '2026-12-20' }),
      todo('done-new', { done: true, doneAt: '2026-12-02T00:00:00Z' }),
      todo('soon', { due: '2026-12-03' }),
    ]);
    expect(sorted.map((t) => t.id)).toEqual(['soon', 'later', 'undated', 'done-new', 'done-old']);
  });
});
