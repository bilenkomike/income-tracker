import { lastDayOfMonth } from './dates';
import { expectedPay } from './pay';
import type { ActualPay, Advance, BalanceSnapshot, Expense, IncomeEntry, IsoDate, IsoMonth, Ledger, Note, Planner, Shift, Todo } from './types';

/** Everything that happens on one day, for the calendar. */
export interface CalendarDay {
  date: IsoDate;
  shifts: Shift[];
  /** Hourly pay expected that day (not came yet), per restaurant and work month. */
  payExpected: { workplaceId: string; workMonth: IsoMonth; shifts: Shift[] }[];
  /** Hourly pay that came that day. */
  payCame: ActualPay[];
  /** Avans received that day. */
  advances: Advance[];
  income: IncomeEntry[];
  expenses: Expense[];
  balances: BalanceSnapshot[];
  todos: Todo[];
  notes: Note[];
}

const emptyDay = (date: IsoDate): CalendarDay => ({
  date,
  shifts: [],
  payExpected: [],
  payCame: [],
  advances: [],
  income: [],
  expenses: [],
  balances: [],
  todos: [],
  notes: [],
});

export function isEmptyDay(d: CalendarDay): boolean {
  return (
    d.shifts.length + d.payExpected.length + d.payCame.length + d.advances.length + d.income.length + d.expenses.length +
      d.balances.length + d.todos.length + d.notes.length ===
    0
  );
}

/** Every day of `month` with what happens on it. */
export function calendarMonth(ledger: Ledger, planner: Planner, month: IsoMonth): Map<IsoDate, CalendarDay> {
  const days = new Map<IsoDate, CalendarDay>();
  const last = Number(lastDayOfMonth(month).slice(8, 10));
  for (let i = 1; i <= last; i++) {
    const date = `${month}-${String(i).padStart(2, '0')}`;
    days.set(date, emptyDay(date));
  }
  const at = (date: IsoDate | undefined) => (date ? days.get(date) : undefined);

  for (const s of ledger.shifts) at(s.date)?.shifts.push(s);
  for (const p of expectedPay(ledger)) at(p.date)?.payExpected.push({ workplaceId: p.workplaceId, workMonth: p.workMonth, shifts: p.shifts });
  for (const a of ledger.actualPay ?? []) at(a.date)?.payCame.push(a);
  for (const a of ledger.advances ?? []) at(a.date)?.advances.push(a);
  for (const i of ledger.income) at(i.date)?.income.push(i);
  for (const e of ledger.expenses) at(e.date)?.expenses.push(e);
  for (const b of ledger.balances) at(b.date)?.balances.push(b);
  for (const t of planner.todos) at(t.due)?.todos.push(t);
  for (const n of planner.notes) at(n.date)?.notes.push(n);

  for (const d of days.values()) {
    d.todos.sort((a, b) => Number(a.done) - Number(b.done) || a.createdAt.localeCompare(b.createdAt));
    d.notes.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  return days;
}

/** The weeks of `month` as rows of 7 cells, Monday first; cells outside the month are undefined. */
export function monthGrid(month: IsoMonth): (IsoDate | undefined)[][] {
  const [y, m] = month.split('-').map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const last = Number(lastDayOfMonth(month).slice(8, 10));
  const cells: (IsoDate | undefined)[] = Array(offset).fill(undefined);
  for (let i = 1; i <= last; i++) cells.push(`${month}-${String(i).padStart(2, '0')}`);
  while (cells.length % 7) cells.push(undefined);
  const weeks: (IsoDate | undefined)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** Open to-dos first (overdue and soonest due on top, then ones with no date), then done ones, latest done first. */
export function sortTodos(todos: Todo[]): Todo[] {
  return [...todos].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    if (a.done) return (b.doneAt ?? '').localeCompare(a.doneAt ?? '');
    if (a.due && b.due) return a.due.localeCompare(b.due) || a.createdAt.localeCompare(b.createdAt);
    if (a.due || b.due) return a.due ? -1 : 1;
    return a.createdAt.localeCompare(b.createdAt);
  });
}
