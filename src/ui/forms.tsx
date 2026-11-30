import { useState, type FormEvent, type ReactNode } from 'react';
import {
  DEFAULT_CURRENCY,
  formatMoney,
  money,
  shiftPay,
  toMajor,
  todayIso,
  localTime,
  type ActualPay,
  type BalanceSnapshot,
  type Money,
  type Expense,
  type IncomeEntry,
  type Ledger,
  type Shift,
  type Workplace,
} from '../domain';
import { db, newId } from '../data/db';
import { DEFAULT_EXPENSE_CATEGORIES } from './currencies';
import { Field, MoneyField } from './fields';
import { amountText, hoursBetween, parseAmount } from './parse';

export type Editing =
  | { kind: 'shift'; entry?: Shift }
  | { kind: 'income'; entry?: IncomeEntry }
  | { kind: 'expense'; entry?: Expense }
  | { kind: 'balance'; entry?: BalanceSnapshot }
  | { kind: 'workplace'; entry?: Workplace }
  | { kind: 'tips'; entry: Shift }
  | { kind: 'actualPay'; workplaceId: string; month: string; estimate?: Money; entry?: ActualPay };

const TITLES: Record<Editing['kind'], string> = {
  shift: 'Shift',
  income: 'Income',
  expense: 'Expense',
  balance: 'Balance',
  workplace: 'Restaurant',
  tips: 'Tips',
  actualPay: 'Actual pay',
};

export function EditorSheet({
  editing,
  ledger,
  onClose,
  onEdit,
}: {
  editing: Editing;
  ledger: Ledger;
  onClose: () => void;
  onEdit: (e: Editing) => void;
}) {
  const isNew = !editing.entry;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={TITLES[editing.kind]} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <h2>
            {editing.kind === 'tips'
              ? 'Add tips'
              : editing.kind === 'actualPay'
                ? 'Actual pay'
                : `${isNew ? 'New' : 'Edit'} ${TITLES[editing.kind].toLowerCase()}`}
          </h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {isNew && (editing.kind === 'shift' || editing.kind === 'income' || editing.kind === 'expense' || editing.kind === 'balance') && (
          <div className="segmented" role="tablist">
            {(['shift', 'income', 'expense', 'balance'] as const).map((k) => (
              <button key={k} role="tab" aria-selected={editing.kind === k} onClick={() => onEdit({ kind: k })}>
                {TITLES[k]}
              </button>
            ))}
          </div>
        )}
        {editing.kind === 'shift' && (
          <ShiftForm key={editing.entry?.id ?? 'new'} entry={editing.entry} ledger={ledger} onDone={onClose} onAddWorkplace={() => onEdit({ kind: 'workplace' })} />
        )}
        {editing.kind === 'income' && <IncomeForm key={editing.entry?.id ?? 'new'} entry={editing.entry} onDone={onClose} />}
        {editing.kind === 'expense' && (
          <ExpenseForm key={editing.entry?.id ?? 'new'} entry={editing.entry} ledger={ledger} onDone={onClose} />
        )}
        {editing.kind === 'balance' && <BalanceForm key={editing.entry?.id ?? 'new'} entry={editing.entry} onDone={onClose} />}
        {editing.kind === 'tips' && (
          <TipsForm key={editing.entry.id} entry={editing.entry} ledger={ledger} onDone={onClose} onEditShift={() => onEdit({ kind: 'shift', entry: editing.entry })} />
        )}
        {editing.kind === 'actualPay' && <ActualPayForm key={`${editing.workplaceId}-${editing.month}`} editing={editing} ledger={ledger} onDone={onClose} />}
        {editing.kind === 'workplace' && <WorkplaceForm key={editing.entry?.id ?? 'new'} entry={editing.entry} onDone={onClose} />}
      </div>
    </div>
  );
}

function FormShell({
  onSubmit,
  onDelete,
  error,
  children,
}: {
  onSubmit: () => Promise<void> | void;
  onDelete?: () => Promise<void> | void;
  error?: string;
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
          Save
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
  ledger,
  onDone,
  onAddWorkplace,
}: {
  entry?: Shift;
  ledger: Ledger;
  onDone: () => void;
  onAddWorkplace: () => void;
}) {
  const places = ledger.workplaces.filter((w) => !w.archived || w.id === entry?.workplaceId);
  const lastShift = [...ledger.shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const initialPlace =
    entry?.workplaceId ?? places.find((p) => p.id === lastShift?.workplaceId)?.id ?? places[0]?.id ?? '';
  const [workplaceId, setWorkplaceId] = useState(initialPlace);
  const [date, setDate] = useState(entry?.date ?? todayIso());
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
    await db.shifts.put({
      id: entry?.id ?? newId(),
      workplaceId,
      date,
      hours: h,
      hourlyRate: money(r, rate.currency),
      cardTips: money(c, card.currency),
      cashTips: money(k, cash.currency),
      note: note.trim() || undefined,
      startedAt: entry?.startedAt,
      endedAt: entry?.endedAt,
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
      <p className="muted small">Not sure yet? Tap Later. The shift stays under “Tips to add” on the Month screen.</p>
    </form>
  );
}

/** The real hourly pay for a restaurant and month, from the payslip, compared with the estimate. */
function ActualPayForm({
  editing,
  ledger,
  onDone,
}: {
  editing: Extract<Editing, { kind: 'actualPay' }>;
  ledger: Ledger;
  onDone: () => void;
}) {
  const { workplaceId, month, estimate } = editing;
  const existing = editing.entry ?? (ledger.actualPay ?? []).find((a) => a.workplaceId === workplaceId && a.month === month);
  const m = useMoneyState(existing?.amount ?? (estimate ? { amountMinor: 0, currency: estimate.currency } : undefined));
  const [date, setDate] = useState(existing?.date ?? todayIso());
  const [note, setNote] = useState(existing?.note ?? '');
  const [error, setError] = useState<string>();
  const place = ledger.workplaces.find((w) => w.id === workplaceId)?.name ?? 'Restaurant';
  const [y, mo] = month.split('-').map(Number);
  const monthName = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(y, mo - 1, 1));

  const a = parseAmount(m.amount);
  const diff =
    estimate && a > 0 && m.currency === estimate.currency
      ? money(a, m.currency).amountMinor - estimate.amountMinor
      : undefined;

  const save = async () => {
    if (!(a > 0)) return setError('Enter the amount from your payslip.');
    if (!date) return setError('Pick the pay date.');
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
        What <strong>{place}</strong> actually paid for your hours in <strong>{monthName}</strong>, without tips. It replaces the
        estimate in that month's totals.
      </p>
      {estimate && (
        <div className="card compare">
          <span className="muted small">Estimated from your shifts</span>
          <strong>{formatMoney(estimate)}</strong>
          {diff !== undefined && (
            <span className={diff < 0 ? 'neg small' : 'pos small'}>
              {diff === 0 ? 'Exactly as estimated' : `${diff > 0 ? '+' : '−'}${formatMoney({ amountMinor: Math.abs(diff), currency: m.currency })} vs estimate`}
              {diff !== 0 && estimate.amountMinor > 0 && ` (${diff > 0 ? '+' : ''}${((diff / estimate.amountMinor) * 100).toFixed(1)}%)`}
            </span>
          )}
        </div>
      )}
      <MoneyField label="Actual pay" amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      <Field label="Paid on">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Note">
        <input value={note} placeholder="Optional" onChange={(e) => setNote(e.target.value)} />
      </Field>
    </FormShell>
  );
}

function IncomeForm({ entry, onDone }: { entry?: IncomeEntry; onDone: () => void }) {
  const m = useMoneyState(entry?.amount);
  const [date, setDate] = useState(entry?.date ?? todayIso());
  const [description, setDescription] = useState(entry?.description ?? '');
  const [error, setError] = useState<string>();
  const save = async () => {
    const a = parseAmount(m.amount);
    if (!(a > 0)) return setError('Enter an amount above 0.');
    if (!date) return setError('Pick a date.');
    await db.income.put({
      id: entry?.id ?? newId(),
      date,
      amount: money(a, m.currency),
      description: description.trim() || undefined,
    });
    onDone();
  };
  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.income.delete(entry.id), onDone()) : undefined}>
      <MoneyField label="Amount" amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Description">
        <input value={description} placeholder="Salary, freelance, gift..." onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </FormShell>
  );
}

function ExpenseForm({ entry, ledger, onDone }: { entry?: Expense; ledger: Ledger; onDone: () => void }) {
  const m = useMoneyState(entry?.amount);
  const [date, setDate] = useState(entry?.date ?? todayIso());
  const [category, setCategory] = useState(entry?.category ?? '');
  const [description, setDescription] = useState(entry?.description ?? '');
  const [error, setError] = useState<string>();
  const categories = [...new Set([...ledger.expenses.map((e) => e.category), ...DEFAULT_EXPENSE_CATEGORIES])];
  const save = async () => {
    const a = parseAmount(m.amount);
    if (!(a > 0)) return setError('Enter an amount above 0.');
    if (!date) return setError('Pick a date.');
    await db.expenses.put({
      id: entry?.id ?? newId(),
      date,
      amount: money(a, m.currency),
      category: category.trim() || 'Other',
      description: description.trim() || undefined,
    });
    onDone();
  };
  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.expenses.delete(entry.id), onDone()) : undefined}>
      <MoneyField label="Amount" amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Category">
        <input list="expense-categories" value={category} placeholder="Groceries" onChange={(e) => setCategory(e.target.value)} />
        <datalist id="expense-categories">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </Field>
      <div className="chips">
        {categories.slice(0, 8).map((c) => (
          <button type="button" key={c} className={c === category ? 'chip active' : 'chip'} onClick={() => setCategory(c)}>
            {c}
          </button>
        ))}
      </div>
      <Field label="Description">
        <input value={description} placeholder="Optional" onChange={(e) => setDescription(e.target.value)} />
      </Field>
    </FormShell>
  );
}

function BalanceForm({ entry, onDone }: { entry?: BalanceSnapshot; onDone: () => void }) {
  const m = useMoneyState(entry?.amount);
  const [date, setDate] = useState(entry?.date ?? todayIso());
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState<string>();
  const save = async () => {
    const a = parseAmount(m.amount);
    if (Number.isNaN(a)) return setError('Enter a number.');
    if (!date) return setError('Pick a date.');
    await db.balances.put({ id: entry?.id ?? newId(), date, amount: money(a, m.currency), note: note.trim() || undefined });
    onDone();
  };
  return (
    <FormShell onSubmit={save} error={error} onDelete={entry ? async () => (await db.balances.delete(entry.id), onDone()) : undefined}>
      <p className="muted">
        How much money you have in total at the end of this day. Income and expenses after this date are added to it.
      </p>
      <MoneyField label="Balance" amount={m.amount} currency={m.currency} onAmount={m.setAmount} onCurrency={m.setCurrency} />
      <Field label="Date">
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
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
  const [error, setError] = useState<string>();
  const save = async () => {
    const r = parseAmount(rate.amount);
    if (!name.trim()) return setError('Give the restaurant a name.');
    if (Number.isNaN(r) || r < 0) return setError('Enter the hourly rate.');
    await db.workplaces.put({ id: entry?.id ?? newId(), name: name.trim(), hourlyRate: money(r, rate.currency), archived });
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
      {entry && (
        <label className="check">
          <input type="checkbox" checked={archived} onChange={(e) => setArchived(e.target.checked)} />
          No longer working here (hide from new shifts)
        </label>
      )}
    </FormShell>
  );
}
