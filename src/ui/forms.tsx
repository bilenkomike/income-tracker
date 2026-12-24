import { useState, type FormEvent, type ReactNode } from 'react';
import {
  advancesFor,
  DEFAULT_CURRENCY,
  formatMoney,
  money,
  shiftPay,
  toMajor,
  todayIso,
  localTime,
  expectedPayDate,
  openingDate,
  payLeft,
  paysNextMonth,
  sumSame,
  DEFAULT_PAY_DAY,
  shiftMonth,
  shiftTimesOn,
  type ActualPay,
  type Advance,
  type BalanceSnapshot,
  type Category,
  type CategoryKind,
  type Money,
  type Expense,
  type IncomeEntry,
  type Ledger,
  type Note,
  type Shift,
  type Todo,
  type Workplace,
} from '../domain';
import { db, newId } from '../data/db';
import { addCategory, deleteCategory, renameCategory, sortCategories, usageCount } from '../data/categories';
import { Icon } from './bits';
import { AmountPad, Field, MoneyField } from './fields';
import { formatDate, monthName } from './hooks';
import { amountText, hoursBetween, parseAmount } from './parse';
import { categoryIcon } from './look';
import { NoteForm, TodoForm } from './PlannerForms';
import { Sheet } from './Sheet';

export type Editing =
  | { kind: 'shift'; entry?: Shift; workplaceId?: string; date?: string }
  | { kind: 'income'; entry?: IncomeEntry; date?: string }
  | { kind: 'expense'; entry?: Expense; date?: string }
  | { kind: 'balance'; entry?: BalanceSnapshot; openingMonth?: string }
  | { kind: 'workplace'; entry?: Workplace }
  | { kind: 'tips'; entry: Shift }
  | { kind: 'actualPay'; workplaceId: string; month: string; estimate?: Money; entry?: ActualPay }
  | { kind: 'advance'; workplaceId?: string; date?: string; entry?: Advance }
  | { kind: 'category'; categoryKind: CategoryKind; entry?: Category }
  | { kind: 'todo'; entry?: Todo; due?: string }
  | { kind: 'note'; entry?: Note; date?: string };

const TITLES: Record<Editing['kind'], string> = {
  shift: 'Shift',
  income: 'Income',
  expense: 'Expense',
  balance: 'Balance',
  workplace: 'Restaurant',
  tips: 'Tips',
  actualPay: 'Pay came',
  advance: 'Avans',
  category: 'Category',
  todo: 'To-do',
  note: 'Note',
};

export function EditorSheet({
  editing,
  ledger,
  onClose,
  onEdit,
  onShowShifts,
}: {
  editing: Editing;
  ledger: Ledger;
  onClose: () => void;
  onEdit: (e: Editing) => void;
  /** Open the Shifts screen for one restaurant and month. */
  onShowShifts?: (workplaceId: string, month: string) => void;
}) {
  const isNew = !editing.entry;
  const title =
    editing.kind === 'tips'
              ? 'Add tips'
              : editing.kind === 'actualPay'
                ? 'Pay came'
                : editing.kind === 'balance' && editing.openingMonth
                  ? 'Opening balance'
                  : editing.kind === 'category'
                    ? `${isNew ? 'New' : 'Edit'} ${editing.categoryKind} category`
                    : editing.kind === 'todo' || editing.kind === 'note'
                      ? `${isNew ? 'New' : 'Edit'} ${editing.kind === 'todo' ? 'to-do' : 'note'}`
                      : `${isNew ? 'New' : 'Edit'} ${TITLES[editing.kind].toLowerCase()}`;
  return (
    <Sheet title={title} label={TITLES[editing.kind]} onClose={onClose}>
        {isNew && (editing.kind === 'shift' || editing.kind === 'income' || editing.kind === 'expense' || editing.kind === 'balance') && (
          <div className="segmented" role="tablist">
            {(['shift', 'income', 'expense', 'balance'] as const).map((k) => (
              <button
                key={k}
                role="tab"
                aria-selected={editing.kind === k}
                onClick={() => onEdit(k === 'balance' ? { kind: k } : { kind: k, date: 'date' in editing ? editing.date : undefined })}
              >
                {TITLES[k]}
              </button>
            ))}
          </div>
        )}
        {editing.kind === 'shift' && (
          <ShiftForm key={editing.entry?.id ?? 'new'} entry={editing.entry} workplaceId={editing.workplaceId} date={editing.date} ledger={ledger} onDone={onClose} onAddWorkplace={() => onEdit({ kind: 'workplace' })} />
        )}
        {editing.kind === 'income' && isNew && ledger.workplaces.some((w) => !w.archived) && (
          <button className="link-btn small avans-link" onClick={() => onEdit({ kind: 'advance', date: editing.date })}>
            Is it an avans from a restaurant? ›
          </button>
        )}
        {editing.kind === 'advance' && (
          <AdvanceForm key={editing.entry?.id ?? 'new'} entry={editing.entry} workplaceId={editing.workplaceId} date={editing.date} ledger={ledger} onDone={onClose} />
        )}
        {editing.kind === 'income' && (
          <EntryForm key={editing.entry?.id ?? 'new'} kind="income" entry={editing.entry} date={editing.date} ledger={ledger} onDone={onClose} />
        )}
        {editing.kind === 'expense' && (
          <EntryForm key={editing.entry?.id ?? 'new'} kind="expense" entry={editing.entry} date={editing.date} ledger={ledger} onDone={onClose} />
        )}
        {editing.kind === 'balance' && (
          <BalanceForm key={editing.entry?.id ?? editing.openingMonth ?? 'new'} entry={editing.entry} openingMonth={editing.openingMonth} onDone={onClose} />
        )}
        {editing.kind === 'category' && (
          <CategoryForm key={editing.entry?.id ?? 'new'} kind={editing.categoryKind} entry={editing.entry} ledger={ledger} onDone={onClose} />
        )}
        {editing.kind === 'tips' && (
          <TipsForm key={editing.entry.id} entry={editing.entry} ledger={ledger} onDone={onClose} onEditShift={() => onEdit({ kind: 'shift', entry: editing.entry })} />
        )}
        {editing.kind === 'actualPay' && <ActualPayForm
            key={`${editing.workplaceId}-${editing.month}`}
            editing={editing}
            ledger={ledger}
            onDone={onClose}
            onShowShifts={onShowShifts && (() => (onClose(), onShowShifts(editing.workplaceId, editing.month)))}
          />}
        {editing.kind === 'todo' && <TodoForm key={editing.entry?.id ?? 'new'} entry={editing.entry} due={editing.due} onDone={onClose} />}
        {editing.kind === 'note' && <NoteForm key={editing.entry?.id ?? 'new'} entry={editing.entry} date={editing.date} onDone={onClose} />}
        {editing.kind === 'workplace' && <WorkplaceForm key={editing.entry?.id ?? 'new'} entry={editing.entry} onDone={onClose} />}
    </Sheet>
  );
}

export function FormShell({
  onSubmit,
  onDelete,
  error,
  saveLabel = 'Save',
  children,
}: {
  onSubmit: () => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
  error?: string;
  saveLabel?: string;
  children: ReactNode;
}) {
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    await onSubmit();
  };
  return (
    <form className="form" onSubmit={submit} noValidate>
      {children}
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        {onDelete && (
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              if (window.confirm('Delete this entry?')) await onDelete();
            }}
          >
            Delete
          </button>
        )}
        <button type="submit" className="btn primary">
          {saveLabel}
        </button>
      </div>
    </form>
  );
}

function useMoneyState(initial?: { amountMinor: number; currency: string }) {
  const [amount, setAmount] = useState(initial ? amountText(toMajor(initial)) : '');
  const [currency, setCurrency] = useState(initial?.currency ?? DEFAULT_CURRENCY);
  return { amount, setAmount, currency, setCurrency };
}

function ShiftForm({
  entry,
  workplaceId: presetPlace,
  date: presetDate,
  ledger,
  onDone,
  onAddWorkplace,
}: {
  entry?: Shift;
  workplaceId?: string;
  date?: string;
  ledger: Ledger;
  onDone: () => void;
  onAddWorkplace: () => void;
}) {
  const places = ledger.workplaces.filter((w) => !w.archived || w.id === entry?.workplaceId);
  const lastShift = [...ledger.shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const initialPlace =
    entry?.workplaceId ?? places.find((p) => p.id === presetPlace)?.id ?? places.find((p) => p.id === lastShift?.workplaceId)?.id ?? places[0]?.id ?? '';
  const [workplaceId, setWorkplaceId] = useState(initialPlace);
  const [date, setDate] = useState(entry?.date ?? presetDate ?? todayIso());
  const [hours, setHours] = useState(entry ? String(entry.hours) : '');
  const [start, setStart] = useState(entry?.startedAt ? localTime(entry.startedAt) : '');
  const [end, setEnd] = useState(entry?.endedAt ? localTime(entry.endedAt) : '');
  const rate = useMoneyState(entry?.hourlyRate ?? places.find((p) => p.id === initialPlace)?.hourlyRate);
  const card = useMoneyState(entry?.cardTips);
  const cash = useMoneyState(entry?.cashTips);
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string>();

  if (places.length === 0) {
    return (
      <div className="empty">
        <p>Add the restaurant you work at first, with its hourly rate.</p>
        <button className="btn primary" onClick={onAddWorkplace}>
          Add restaurant
        </button>
      </div>
    );
  }

  const pickPlace = (id: string) => {
    setWorkplaceId(id);
    const w = places.find((p) => p.id === id);
    if (w && !entry) {
      rate.setAmount(amountText(toMajor(w.hourlyRate)));
      rate.setCurrency(w.hourlyRate.currency);
    }
  };

  const setTimes = (s: string, e: string) => {
    setStart(s);
    setEnd(e);
    const h = hoursBetween(s, e);
    if (h !== undefined) setHours(String(h));
  };

  /** The typed From/To, kept as the shift's start and end so the Shifts screen can show them. */
  const savedTimes = () => {
    const sameAsTimer =
      entry?.startedAt && entry.endedAt && date === entry.date && start === localTime(entry.startedAt) && end === localTime(entry.endedAt);
    if (sameAsTimer) return { startedAt: entry.startedAt, endedAt: entry.endedAt };
    const t = shiftTimesOn(date, start, end);
    return { startedAt: t?.startedAt, endedAt: t?.endedAt };
  };

  const h = parseAmount(hours);
  const r = parseAmount(rate.amount);
  const preview =
    h > 0 && r >= 0 ? formatMoney(shiftPay({ hours: h, hourlyRate: money(r, rate.currency) } as Shift)) : undefined;

  const save = async () => {
    const c = parseAmount(card.amount);
    const k = parseAmount(cash.amount);
    if (!workplaceId) return setError('Pick a restaurant.');
    if (!date) return setError('Pick a date.');
    if (!(h > 0) || h > 24) return setError('Hours must be between 0 and 24.');
    if ([r, c, k].some((v) => Number.isNaN(v) || v < 0)) return setError('Amounts must be positive numbers.');
    if (!start !== !end) return setError('Enter both From and To, or leave both empty.');
    await db.shifts.put({
      id: entry?.id ?? newId(),
      workplaceId,
      date,
      hours: h,
      hourlyRate: money(r, rate.currency),
      cardTips: money(c, card.currency),
      cashTips: money(k, cash.currency),
      note: note.trim() || undefined,
      ...savedTimes(),
      // Still waiting for tips only while none have been entered.
      tipsPending: entry?.tipsPending && c === 0 && k === 0 ? true : undefined,
    });
    onDone();
  };

  return (
    <FormShell
      onSubmit={save}
      error={error}
      onDelete={entry ? async () => (await db.shifts.delete(entry.id), onDone()) : undefined}
    >
      <Field label="Restaurant">
        <select value={workplaceId} onChange={(e) => pickPlace(e.target.value)}>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="row">
        <Field label="From">
          <input type="time" value={start} onChange={(e) => setTimes(e.target.value, end)} />
        </Field>
        <Field label="To">
          <input type="time" value={end} onChange={(e) => setTimes(start, e.target.value)} />
        </Field>
        <Field label="Hours">
          <input inputMode="decimal" placeholder="8" value={hours} onChange={(e) => setHours(e.target.value)} />
        </Field>
      </div>
      <MoneyField
        label="Hourly rate"
        amount={rate.amount}
        currency={rate.currency}
        onAmount={rate.setAmount}
        onCurrency={rate.setCurrency}
        hint={preview && `Pay for this shift: ${preview}`}
      />
      <MoneyField label="Card tips" amount={card.amount} currency={card.currency} onAmount={card.setAmount} onCurrency={card.setCurrency} />
      <MoneyField label="Cash tips" amount={cash.amount} currency={cash.currency} onAmount={cash.setAmount} onCurrency={cash.setCurrency} />
      <Field label="Note">
        <input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

/** Quick tips entry for a shift that was ended with the timer. */
function TipsForm({ entry, ledger, onDone, onEditShift }: { entry: Shift; ledger: Ledger; onDone: () => void; onEditShift: () => void }) {
  const card = useMoneyState(entry.cardTips.amountMinor ? entry.cardTips : { amountMinor: 0, currency: entry.hourlyRate.currency });
  const cash = useMoneyState(entry.cashTips.amountMinor ? entry.cashTips : { amountMinor: 0, currency: entry.hourlyRate.currency });
  const [error, setError] = useState<string>();
  const place = ledger.workplaces.find((w) => w.id === entry.workplaceId)?.name ?? 'Shift';
  const times = entry.startedAt && entry.endedAt ? `${localTime(entry.startedAt)}–${localTime(entry.endedAt)} · ` : '';

  const save = async (noTips = false) => {
    const c = noTips ? 0 : parseAmount(card.amount);
    const k = noTips ? 0 : parseAmount(cash.amount);
    if ([c, k].some((v) => Number.isNaN(v) || v < 0)) return setError('Tips must be positive numbers.');
    await db.shifts.update(entry.id, {
      cardTips: money(c, card.currency),
      cashTips: money(k, cash.currency),
      tipsPending: undefined,
    });
    onDone();
  };

  return (
    <form className="form" onSubmit={(e) => (e.preventDefault(), save())} noValidate>
      <div className="card shift-recap">
        <strong>{place}</strong>
        <span className="muted small">
          {times}
          {entry.hours} h × {formatMoney(entry.hourlyRate)} = {formatMoney(shiftPay(entry))}
        </span>
        <button type="button" className="link-btn small" onClick={onEditShift}>
          Fix hours or times
        </button>
      </div>
      <MoneyField label="Card tips" amount={card.amount} currency={card.currency} onAmount={card.setAmount} onCurrency={card.setCurrency} />
      <MoneyField label="Cash tips" amount={cash.amount} currency={cash.currency} onAmount={cash.setAmount} onCurrency={cash.setCurrency} />
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        <button type="button" className="btn" onClick={onDone}>
          Later
        </button>
        <button type="button" className="btn" onClick={() => save(true)}>
          No tips
        </button>
        <button type="submit" className="btn primary">
          Save tips
        </button>
      </div>
      <p className="muted small">Not sure yet? Tap Later. The shift stays marked “Add tips” on Home.</p>
    </form>
  );
}

/**
 * "Pay came": the exact hourly pay a restaurant paid for a month of work. It replaces the estimate in the totals
 * and is added to the balance on the day it came.
 */
function ActualPayForm({
  editing,
  ledger,
  onDone,
  onShowShifts,
}: {
  editing: Extract<Editing, { kind: 'actualPay' }>;
  ledger: Ledger;
  onDone: () => void;
  onShowShifts?: () => void;
}) {
  const { workplaceId, month } = editing;
  const existing = editing.entry ?? (ledger.actualPay ?? []).find((a) => a.workplaceId === workplaceId && a.month === month);
  const workplace = ledger.workplaces.find((w) => w.id === workplaceId);
  const shifts = ledger.shifts.filter((s) => s.workplaceId === workplaceId && s.date.startsWith(`${month}-`));
  const estimate =
    editing.estimate ??
    (shifts.length > 0 && shifts.every((s) => s.hourlyRate.currency === shifts[0].hourlyRate.currency)
      ? { amountMinor: shifts.reduce((n, s) => n + shiftPay(s).amountMinor, 0), currency: shifts[0].hourlyRate.currency }
      : undefined);
  const advances = advancesFor(ledger, workplaceId, month);
  /** What should still come: the estimate minus the avans. */
  const left = payLeft(estimate, advances);
  const hours = Math.round(shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100;
  const m = useMoneyState(existing?.amount ?? (estimate ? { amountMinor: 0, currency: estimate.currency } : workplace?.hourlyRate && { amountMinor: 0, currency: workplace.hourlyRate.currency }));
  const [date, setDate] = useState(existing?.date ?? todayIso());
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string>();
  const place = workplace?.name ?? 'Restaurant';
  const expected = expectedPayDate(workplace, month);

  const a = parseAmount(m.amount);
  const diff =
    estimate && left && a > 0 && m.currency === estimate.currency
      ? money(a, m.currency).amountMinor + advances.reduce((n, x) => n + x.amount.amountMinor, 0) - estimate.amountMinor
      : undefined;

  const save = async () => {
    // 0 is fine when the avans was all of the pay.
    if (!(a > 0 || (a === 0 && m.amount.trim() && advances.length > 0))) return setError('Enter the exact amount you got.');
    if (!date) return setError('Pick the day it came.');
    await db.actualPay.put({
      id: existing?.id ?? newId(),
      workplaceId,
      month,
      amount: money(a, m.currency),
      date,
      note: note.trim() || undefined,
    });
    onDone();
  };

  return (
    <FormShell
      onSubmit={save}
      error={error}
      onDelete={existing ? async () => (await db.actualPay.delete(existing.id), onDone()) : undefined}
    >
      <p className="muted">
        The exact hourly pay <strong>{place}</strong> paid for your {hours > 0 ? `${hours} h ` : ''}in <strong>{monthName(month)}</strong>,
        without tips. It replaces the estimate{paysNextMonth(workplace) ? ` in ${monthName(shiftMonth(month, 1))}` : ''} and goes into your
        balance on the day it came.
        {advances.length > 0 && <> Enter only what came now, without the avans.</>}
        {expected && !existing && <> Expected around {formatDate(expected)}.</>}
      </p>
      {estimate && (
        <div className="card compare">
          <span className="muted small">Estimated from your shifts</span>
          <strong>{formatMoney(estimate)}</strong>
          {advances.map((x) => (
            <span key={x.id} className="small">
              −{formatMoney(x.amount)} avans, {formatDate(x.date)}
            </span>
          ))}
          {advances.length > 0 && left && <strong>{formatMoney(left)} left to come</strong>}
          {diff !== undefined && (
            <span className={diff < 0 ? 'neg small' : 'pos small'}>
              {diff === 0 ? 'Exactly as estimated' : `${diff > 0 ? '+' : '−'}${formatMoney({ amountMinor: Math.abs(diff), currency: m.currency })} vs estimate`}
              {diff !== 0 && estimate.amountMinor > 0 && ` (${diff > 0 ? '+' : ''}${((diff / estimate.amountMinor) * 100).toFixed(1)}%)`}
            </span>
          )}
          {!m.amount && left && (
            <button type="button" className="link-btn small" onClick={() => m.setAmount(amountText(toMajor(left)) || '0')}>
              It was exactly {advances.length > 0 ? 'what was left' : 'the estimate'}
            </button>
          )}
        </div>
      )}
      {shifts.length > 0 && (
        <details className="card breakdown">
          <summary>
            {shifts.length} {shifts.length === 1 ? 'shift' : 'shifts'} · {hours} h
          </summary>
          <dl className="lines">
            {[...shifts]
              .sort((a, b) => a.date.localeCompare(b.date) || (a.startedAt ?? '').localeCompare(b.startedAt ?? ''))
              .map((s) => (
                <div key={s.id} className="line-group">
                  <dt>
                    {formatDate(s.date)}
                    {s.startedAt && s.endedAt && (
                      <span className="muted small">
                        {' '}
                        {localTime(s.startedAt)}–{localTime(s.endedAt)}
                      </span>
                    )}
                  </dt>
                  <dd>{s.hours} h</dd>
                </div>
              ))}
          </dl>
          {onShowShifts && (
            <button type="button" className="link-btn small" onClick={onShowShifts}>
              Open in Shifts ›
            </button>
          )}
        </details>
      )}
      <MoneyField label="Amount that came" amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      <Field label="Came on">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Note">
        <input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

/** Avans: part of a month's hourly pay that came early. It comes off the pay still to come for that month. */
function AdvanceForm({
  entry,
  workplaceId: presetPlace,
  date: presetDate,
  ledger,
  onDone,
}: {
  entry?: Advance;
  workplaceId?: string;
  date?: string;
  ledger: Ledger;
  onDone: () => void;
}) {
  const places = ledger.workplaces.filter((w) => !w.archived || w.id === entry?.workplaceId || w.id === presetPlace);
  const lastShift = [...ledger.shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const [workplaceId, setWorkplaceId] = useState(
    entry?.workplaceId ?? presetPlace ?? places.find((p) => p.id === lastShift?.workplaceId)?.id ?? places[0]?.id ?? '',
  );
  const place = places.find((p) => p.id === workplaceId);
  const m = useMoneyState(entry?.amount ?? (place && { amountMinor: 0, currency: place.hourlyRate.currency }));
  const [date, setDate] = useState(entry?.date ?? presetDate ?? todayIso());
  // Until a month is picked, the avans is for the month it came in.
  const [pickedMonth, setPickedMonth] = useState(entry?.month);
  const month = pickedMonth ?? date.slice(0, 7);
  const [alreadyCounted, setAlreadyCounted] = useState(!!entry?.alreadyCounted);
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string>();

  const a = parseAmount(m.amount);
  const others = month ? advancesFor(ledger, workplaceId, month).filter((x) => x.id !== entry?.id) : [];
  const estimate = sumSame(ledger.shifts.filter((s) => s.workplaceId === workplaceId && s.date.startsWith(`${month}-`)).map(shiftPay));
  const before = estimate && estimate.amountMinor > 0 ? payLeft(estimate, others) : undefined;
  const left = before && a > 0 && m.currency === before.currency ? { ...before, amountMinor: before.amountMinor - money(a, m.currency).amountMinor } : undefined;
  const came = (ledger.actualPay ?? []).find((x) => x.workplaceId === workplaceId && x.month === month);

  const save = async () => {
    if (!workplaceId) return setError('Pick a restaurant.');
    if (!(a > 0)) return setError('Enter an amount above 0.');
    if (!date) return setError('Pick the day it came.');
    if (!/^\d{4}-\d{2}$/.test(month)) return setError('Pick the month it is part of the pay for.');
    await db.advances.put({
      id: entry?.id ?? newId(),
      workplaceId,
      month,
      amount: money(a, m.currency),
      date,
      alreadyCounted: alreadyCounted || undefined,
      note: note.trim() || undefined,
    });
    onDone();
  };

  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.advances.delete(entry.id), onDone()) : undefined}>
      <Field label="Restaurant">
        <select value={workplaceId} onChange={(e) => setWorkplaceId(e.target.value)}>
          {places.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Field>
      <MoneyField label="Avans" amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      <div className="range-row">
        <Field label="Came on">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="For work in">
          <input type="month" value={month} onChange={(e) => setPickedMonth(e.target.value)} />
        </Field>
      </div>
      <label className="check">
        <input type="checkbox" checked={alreadyCounted} onChange={(e) => setAlreadyCounted(e.target.checked)} />
        I already have it: only take it off the pay, don’t add it to income
      </label>
      <div className="card compare">
        <span className="small">
          {alreadyCounted ? 'Your income and balance stay the same.' : 'Added to your income and balance on the day it came.'}
          {!came && month && ` It comes off your ${monthName(month, false)} pay.`}
        </span>
        {left && !came && (
          <span className="small">
            {left.amountMinor >= 0
              ? `Left to come so far: about ${formatMoney(left)}`
              : `That is ${formatMoney({ ...left, amountMinor: -left.amountMinor })} more than you have earned there so far`}
          </span>
        )}
        {came && month && (
          <span className="small neg">
            {monthName(month, false)} pay is already entered as {formatMoney(came.amount)}. If that includes this avans, lower it to what came after the avans.
          </span>
        )}
      </div>
      <Field label="Note">
        <input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

/** Income or expense: amount, date, category (from your list, or type a new one) and description. */
function EntryForm({
  kind,
  entry,
  date: presetDate,
  ledger,
  onDone,
}: {
  kind: CategoryKind;
  entry?: IncomeEntry | Expense;
  date?: string;
  ledger: Ledger;
  onDone: () => void;
}) {
  const m = useMoneyState(entry?.amount);
  const [date, setDate] = useState(entry?.date ?? presetDate ?? todayIso());
  const [category, setCategory] = useState(entry?.category ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [error, setError] = useState<string>();
  const [addingCategory, setAddingCategory] = useState(false);
  const categories = sortCategories((ledger.categories ?? []).filter((c) => c.kind === kind)).map((c) => c.name);
  const table = kind === 'income' ? db.income : db.expenses;

  const save = async () => {
    const a = parseAmount(m.amount);
    if (!(a > 0)) return setError('Enter an amount above 0.');
    if (!date) return setError('Pick a date.');
    const cat = category.trim() || 'Other';
    // A name typed in that is not on the list yet becomes a category.
    if (!categories.some((c) => c.toLowerCase() === cat.toLowerCase())) {
      await addCategory(kind, cat).catch(() => undefined);
    }
    const id = entry?.id ?? newId();
    const row = { id, date, amount: money(a, m.currency), category: cat, description: description.trim() || undefined };
    if (kind === 'income') await db.income.put(row);
    else await db.expenses.put(row);
    onDone();
  };
  // Shown in place of the entry's fields, not in a new sheet, so everything typed so far is kept.
  if (addingCategory) {
    return (
      <>
        <h3>New category</h3>
        <CategoryForm
          kind={kind}
          ledger={ledger}
          onDone={() => setAddingCategory(false)}
          onPick={(name) => {
            setCategory(name);
            setAddingCategory(false);
          }}
        />
      </>
    );
  }

  // A category that is no longer on the list still shows on the entries that use it.
  const choices = category && !categories.includes(category) ? [category, ...categories] : categories;
  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await table.delete(entry.id), onDone()) : undefined} saveLabel={`Save ${kind}`}>
      <AmountPad amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency}>
        <div className="chips scroll-chips" role="group" aria-label="Category">
          {choices.map((c) => (
            <button type="button" key={c} className={c === category ? 'chip active' : 'chip'} aria-pressed={c === category} onClick={() => setCategory(c === category ? '' : c)}>
              <Icon name={categoryIcon(c, kind)} size={18} /> {c}
            </button>
          ))}
          <button type="button" className="chip ghost" onClick={() => setAddingCategory(true)}>
            + New
          </button>
        </div>
        <div className="date-note">
          <input type="date" aria-label="Date" value={date} onChange={(e) => setDate(e.target.value)} />
          <input value={description} aria-label="Description" placeholder="Add a note" onChange={(e) => setDescription(e.target.value)} />
        </div>
      </AmountPad>
    </FormShell>
  );
}

function CategoryForm({
  kind,
  entry,
  ledger,
  onDone,
  onPick,
}: {
  kind: CategoryKind;
  entry?: Category;
  ledger: Ledger;
  onDone: () => void;
  /** Set when adding from an income or expense: gets the name to use on it (also when it was on the list already). */
  onPick?: (name: string) => void;
}) {
  const [name, setName] = useState(entry?.name ?? '');
  const [error, setError] = useState<string>();
  const used = entry ? usageCount(ledger, entry) : 0;
  const save = async () => {
    try {
      if (onPick) {
        const typed = name.trim();
        const existing = (ledger.categories ?? []).find((c) => c.kind === kind && c.name.toLowerCase() === typed.toLowerCase());
        if (!existing) await addCategory(kind, typed);
        return onPick(existing?.name ?? typed);
      }
      if (entry) await renameCategory(entry, name);
      else await addCategory(kind, name);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save.');
    }
  };
  const canDelete = entry && entry.name !== 'Other';
  return (
    <form className="form" onSubmit={(e) => (e.preventDefault(), save())} noValidate>
      <Field
        label="Name"
        hint={entry ? `${used} ${used === 1 ? 'entry uses' : 'entries use'} it. Renaming updates them too; a name that already exists merges the two.` : undefined}
      >
        <input value={name} autoFocus placeholder={kind === 'income' ? 'Bonus' : 'Coffee'} onChange={(e) => setName(e.target.value)} />
      </Field>
      {error && <p className="form-error">{error}</p>}
      <div className="form-actions">
        {onPick && (
          <button type="button" className="btn" onClick={onDone}>
            Back
          </button>
        )}
        {canDelete && (
          <button
            type="button"
            className="btn danger"
            onClick={async () => {
              const msg = used > 0 ? `Delete “${entry.name}”? Its ${used} ${used === 1 ? 'entry moves' : 'entries move'} to “Other”.` : `Delete “${entry.name}”?`;
              if (window.confirm(msg)) {
                await deleteCategory(entry);
                onDone();
              }
            }}
          >
            Delete
          </button>
        )}
        <button type="submit" className="btn primary">
          Save
        </button>
      </div>
    </form>
  );
}

function BalanceForm({ entry, openingMonth, onDone }: { entry?: BalanceSnapshot; openingMonth?: string; onDone: () => void }) {
  const m = useMoneyState(entry?.amount);
  const [month, setMonth] = useState(openingMonth);
  const [date, setDate] = useState(entry?.date ?? todayIso());
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string>();
  const save = async () => {
    const a = parseAmount(m.amount);
    if (Number.isNaN(a)) return setError('Enter a number.');
    const d = month ? openingDate(month) : date;
    if (!d) return setError('Pick a date.');
    await db.balances.put({
      id: entry?.id ?? newId(),
      date: d,
      amount: money(a, m.currency),
      note: note.trim() || (month ? `Opening balance ${monthName(month)}` : undefined),
    });
    onDone();
  };
  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.balances.delete(entry.id), onDone()) : undefined}>
      {month ? (
        <p className="muted">
          All the money you had when <strong>{monthName(month)}</strong> started, before any income or expenses that month. You can
          enter it any time; everything dated from the 1st on is added to it.
        </p>
      ) : (
        <p className="muted">
          How much money you have in total at the end of this day. Income and expenses after this date are added to it.
        </p>
      )}
      <MoneyField label={month ? 'Opening balance' : 'Balance'} amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      {month ? (
        <Field label="Month">
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </Field>
      ) : (
        <Field label="Date">
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      )}
      <button type="button" className="link-btn small" onClick={() => setMonth(month ? undefined : todayIso().slice(0, 7))}>
        {month ? 'Enter a balance for a specific day instead' : 'Enter the opening balance of a month instead'}
      </button>
      <Field label="Note">
        <input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

function WorkplaceForm({ entry, onDone }: { entry?: Workplace; onDone: () => void }) {
  const [name, setName] = useState(entry?.name ?? '');
  const rate = useMoneyState(entry?.hourlyRate);
  const [archived, setArchived] = useState(entry?.archived ?? false);
  const [nextMonth, setNextMonth] = useState(entry ? paysNextMonth(entry) : true);
  const [payDay, setPayDay] = useState(String(entry?.payDay || DEFAULT_PAY_DAY));
  const [error, setError] = useState<string>();
  const save = async () => {
    const r = parseAmount(rate.amount);
    const day = Number(payDay);
    if (!name.trim()) return setError('Give the restaurant a name.');
    if (Number.isNaN(r) || r < 0) return setError('Enter the hourly rate.');
    if (nextMonth && !(Number.isInteger(day) && day >= 1 && day <= 31)) return setError('Pay day must be a day of the month, 1 to 31.');
    await db.workplaces.put({
      id: entry?.id ?? newId(),
      name: name.trim(),
      hourlyRate: money(r, rate.currency),
      archived,
      payDay: nextMonth ? day : 0,
    });
    onDone();
  };
  return (
    <FormShell onSubmit={save} error={error}>
      <Field label="Name">
        <input value={name} placeholder="Restaurant name" onChange={(e) => setName(e.target.value)} />
      </Field>
      <MoneyField
        label="Hourly rate"
        amount={rate.amount}
        currency={rate.currency}
        onAmount={rate.setAmount}
        onCurrency={rate.setCurrency}
        hint="Used for new shifts. Changing it does not change shifts you already saved."
      />
      <Field label="Hourly pay comes">
        <select value={nextMonth ? 'next' : 'same'} onChange={(e) => setNextMonth(e.target.value === 'next')}>
          <option value="next">Next month, on a pay day</option>
          <option value="same">Same month (count it on the shift days)</option>
        </select>
      </Field>
      {nextMonth && (
        <Field
          label="Pay day (approximate day of next month)"
          hint="Hours worked in November count as income around this day in December. When the money comes, tap Came and enter the exact amount. Tips always count on the shift day."
        >
          <input inputMode="numeric" value={payDay} onChange={(e) => setPayDay(e.target.value.replace(/\D/g, '').slice(0, 2))} />
        </Field>
      )}
      {entry && (
        <label className="check">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          No longer working here (hide from new shifts)
        </label>
      )}
    </FormShell>
  );
}
