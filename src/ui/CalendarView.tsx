import { useMemo, useState } from 'react';
import {
  advancesFor,
  calendarMonth,
  formatMoney,
  inMonth,
  isEmptyDay,
  monthGrid,
  payLeft,
  shiftPay,
  todayIso,
  type CalendarDay,
  type Ledger,
  type Money,
  type Planner,
  type Shift,
} from '../domain';
import { CategoryAvatar, Icon, IconAvatar, MonthNav, PlaceAvatar } from './bits';
import type { Editing } from './forms';
import { formatDate, formatDay, monthName, shiftMonth, useMonthLabel } from './hooks';
import { toggleTodo } from '../data/planner';

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Estimated pay of a group of shifts (in the first shift's currency; shifts in other currencies are left out). */
function estimate(shifts: Shift[]): Money | undefined {
  if (!shifts.length) return undefined;
  const currency = shifts[0].hourlyRate.currency;
  return { currency, amountMinor: shifts.filter((s) => s.hourlyRate.currency === currency).reduce((n, s) => n + shiftPay(s).amountMinor, 0) };
}

function Dots({ day }: { day: CalendarDay }) {
  const openTodos = day.todos.filter((t) => !t.done).length;
  const dots = [
    day.shifts.length > 0 && 'shift',
    day.payExpected.length > 0 && 'pay',
    (day.income.length > 0 || day.payCame.length > 0 || day.advances.length > 0) && 'in',
    day.expenses.length > 0 && 'out',
    openTodos > 0 && 'todo',
    day.notes.length > 0 && 'note',
  ].filter(Boolean) as string[];
  return (
    <span className="cal-dots" aria-hidden>
      {dots.map((d) => (
        <i key={d} className={`dot ${d}`} />
      ))}
    </span>
  );
}

function describeDay(day: CalendarDay) {
  const parts = [
    day.shifts.length && `${day.shifts.length} shift${day.shifts.length > 1 ? 's' : ''}`,
    day.payExpected.length && 'pay expected',
    day.payCame.length && 'pay came',
    day.advances.length && 'avans',
    day.income.length && 'income',
    day.expenses.length && `${day.expenses.length} expense${day.expenses.length > 1 ? 's' : ''}`,
    day.todos.length && `${day.todos.length} to-do`,
    day.notes.length && `${day.notes.length} note${day.notes.length > 1 ? 's' : ''}`,
  ].filter(Boolean);
  return parts.join(', ');
}

export function CalendarView({
  ledger,
  planner,
  onEdit,
  month,
  setMonth,
}: {
  ledger: Ledger;
  planner: Planner;
  onEdit: (e: Editing) => void;
  month: string;
  setMonth: (m: string) => void;
}) {
  const today = todayIso();
  const label = useMonthLabel(month);
  const [picked, setPicked] = useState<string>(today);
  const selected = inMonth(picked, month) ? picked : inMonth(today, month) ? today : `${month}-01`;
  const days = useMemo(() => calendarMonth(ledger, planner, month), [ledger, planner, month]);
  const weeks = useMemo(() => monthGrid(month), [month]);
  const day = days.get(selected)!;
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));

  const go = (delta: number) => setMonth(shiftMonth(month, delta));

  return (
    <div className="view">
      <header className="view-head">
        <h1>Calendar</h1>
      </header>

      <section className="card cal">
        <MonthNav label={label} onStep={go} />
        <div className="cal-row cal-weekdays" aria-hidden>
          {WEEKDAYS.map((d) => (
            <span key={d}>{d}</span>
          ))}
        </div>
        <div role="grid" aria-label={label}>
          {weeks.map((w, i) => (
            <div key={i} className="cal-row" role="row">
              {w.map((date, j) =>
                date ? (
                  <button
                    key={date}
                    role="gridcell"
                    className={`cal-day${date === today ? ' today' : ''}${date === selected ? ' selected' : ''}`}
                    aria-selected={date === selected}
                    aria-label={`${formatDate(date)}${isEmptyDay(days.get(date)!) ? '' : `: ${describeDay(days.get(date)!)}`}`}
                    onClick={() => setPicked(date)}
                  >
                    <span className="cal-num">{Number(date.slice(8))}</span>
                    <Dots day={days.get(date)!} />
                  </button>
                ) : (
                  <span key={`x${j}`} className="cal-day blank" />
                ),
              )}
            </div>
          ))}
        </div>
        <p className="cal-legend small muted">
          <span><i className="dot shift" /> shift</span>
          <span><i className="dot pay" /> pay expected</span>
          <span><i className="dot in" /> money in</span>
          <span><i className="dot out" /> expense</span>
          <span><i className="dot todo" /> to-do</span>
          <span><i className="dot note" /> note</span>
        </p>
      </section>

      <div className="day-head">
        <h2 className="section-head">{selected === today ? `Today, ${formatDay(selected)}` : formatDate(selected)}</h2>
        {selected !== today && (
          <button className="link-btn small" onClick={() => (setPicked(today), setMonth(today.slice(0, 7)))}>
            Today
          </button>
        )}
      </div>
      <section className="card day-panel">
        {isEmptyDay(day) && <p className="muted small">Nothing on this day.</p>}

        <ul className="day-items">
          {day.shifts.map((s) => {
            const tips = s.cardTips.amountMinor + s.cashTips.amountMinor;
            return (
              <li key={s.id}>
                <button className="day-item" onClick={() => onEdit(s.tipsPending ? { kind: 'tips', entry: s } : { kind: 'shift', entry: s })}>
                  <PlaceAvatar id={s.workplaceId} places={ledger.workplaces} />
                  <span className="grow">
                    {names.get(s.workplaceId) ?? 'Shift'} · {s.hours} h
                    <span className="muted small">
                      {' '}
                      {s.tipsPending ? '· tips to add' : tips ? `· tips ${formatMoney({ ...s.cardTips, amountMinor: tips })}` : ''}
                    </span>
                  </span>
                  <span className="muted small">{formatMoney(shiftPay(s))}</span>
                </button>
              </li>
            );
          })}
          {day.payExpected.map((p) => (
            <li key={`${p.workplaceId}-${p.workMonth}`}>
              <button className="day-item" onClick={() => onEdit({ kind: 'actualPay', workplaceId: p.workplaceId, month: p.workMonth, estimate: estimate(p.shifts) })}>
                <PlaceAvatar id={p.workplaceId} places={ledger.workplaces} />
                <span className="grow">
                  {names.get(p.workplaceId) ?? 'Restaurant'} pay expected
                  <span className="muted small"> · {monthName(p.workMonth, false)} hours · tap when it came</span>
                </span>
                <span className="muted small">~{formatMoney(payLeft(estimate(p.shifts), advancesFor(ledger, p.workplaceId, p.workMonth)) ?? estimate(p.shifts)!)}</span>
              </button>
            </li>
          ))}
          {day.payCame.map((a) => (
            <li key={a.id}>
              <button className="day-item" onClick={() => onEdit({ kind: 'actualPay', workplaceId: a.workplaceId, month: a.month, entry: a })}>
                <PlaceAvatar id={a.workplaceId} places={ledger.workplaces} />
                <span className="grow">
                  {names.get(a.workplaceId) ?? 'Restaurant'} pay came<span className="muted small"> · {monthName(a.month, false)} hours</span>
                </span>
                <span className="pos">+{formatMoney(a.amount)}</span>
              </button>
            </li>
          ))}
          {day.advances.map((a) => (
            <li key={a.id}>
              <button className="day-item" onClick={() => onEdit({ kind: 'advance', entry: a })}>
                <PlaceAvatar id={a.workplaceId} places={ledger.workplaces} />
                <span className="grow">
                  {names.get(a.workplaceId) ?? 'Restaurant'} avans
                  <span className="muted small">
                    {' '}
                    · part of {monthName(a.month, false)} pay{a.alreadyCounted && ', not added to income'}
                  </span>
                </span>
                <span className={a.alreadyCounted ? 'muted' : 'pos'}>
                  {!a.alreadyCounted && '+'}
                  {formatMoney(a.amount)}
                </span>
              </button>
            </li>
          ))}
          {day.income.map((x) => (
            <li key={x.id}>
              <button className="day-item" onClick={() => onEdit({ kind: 'income', entry: x })}>
                <CategoryAvatar name={x.category ?? ''} kind="income" />
                <span className="grow">{x.description || x.category || 'Income'}</span>
                <span className="pos">+{formatMoney(x.amount)}</span>
              </button>
            </li>
          ))}
          {day.expenses.map((x) => (
            <li key={x.id}>
              <button className="day-item" onClick={() => onEdit({ kind: 'expense', entry: x })}>
                <CategoryAvatar name={x.category} kind="expense" />
                <span className="grow">
                  {x.category}
                  {x.description && <span className="muted small"> · {x.description}</span>}
                </span>
                <span>−{formatMoney(x.amount)}</span>
              </button>
            </li>
          ))}
          {day.balances.map((b) => (
            <li key={b.id}>
              <button className="day-item" onClick={() => onEdit({ kind: 'balance', entry: b })}>
                <IconAvatar name="coin" />
                <span className="grow">Balance set</span>
                <span className="muted">{formatMoney(b.amount)}</span>
              </button>
            </li>
          ))}
          {day.todos.map((t) => (
            <li key={t.id} className="todo-line">
              <button className={`todo-check${t.done ? ' done' : ''}`} aria-label={t.done ? `Mark "${t.title}" not done` : `Mark "${t.title}" done`} onClick={() => toggleTodo(t)}>
                {t.done && <Icon name="check" size={16} />}
              </button>
              <button className={`day-item${t.done ? ' done-text' : ''}`} onClick={() => onEdit({ kind: 'todo', entry: t })}>
                <span className="grow">{t.title}</span>
              </button>
            </li>
          ))}
          {day.notes.map((n) => (
            <li key={n.id}>
              <button className="day-item" onClick={() => onEdit({ kind: 'note', entry: n })}>
                <IconAvatar name="note" />
                <span className="grow note-preview">{n.text}</span>
              </button>
            </li>
          ))}
        </ul>

        <div className="chips day-add">
          <button className="chip ghost" onClick={() => onEdit({ kind: 'shift', date: selected })}>+ Shift</button>
          <button className="chip ghost" onClick={() => onEdit({ kind: 'income', date: selected })}>+ Income</button>
          <button className="chip ghost" onClick={() => onEdit({ kind: 'expense', date: selected })}>+ Expense</button>
          <button className="chip ghost" onClick={() => onEdit({ kind: 'todo', due: selected })}>+ To-do</button>
          <button className="chip ghost" onClick={() => onEdit({ kind: 'note', date: selected })}>+ Note</button>
        </div>
      </section>
    </div>
  );
}
