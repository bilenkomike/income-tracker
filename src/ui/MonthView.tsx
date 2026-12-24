import type { ReactNode } from 'react';
import {
  expectedPayDate,
  formatMoney,
  inMonth,
  localTime,
  openingDate,
  paysNextMonth,
  shiftPay,
  todayIso,
  type Ledger,
  type Money,
  type Shift,
  type Workplace,
} from '../domain';
import { BalanceLines, CategoryAvatar, Icon, IconAvatar, MonthNav, PlaceAvatar, TotalsCard } from './bits';
import type { Editing } from './forms';
import { formatDate, formatDay, monthName, shiftMonth, useConverted, useMonthData, useMonthLabel, useReportCurrency } from './hooks';
import { NeedsAttention, PayslipNudge } from './PayslipNudge';
import { ShiftTimer } from './ShiftTimer';

const fmt = (m?: Money) => (m ? formatMoney(m) : '…');

/** Days that get their own heading in the activity list; older entries are grouped under "Earlier". */
const RECENT_DAYS = 3;

interface Row {
  id: string;
  date: string;
  avatar: ReactNode;
  title: string;
  sub?: string;
  /** Shown only on the most recent days, to keep the list short. */
  detail?: string;
  /** Left out for a shift that adds no money this month. */
  amount?: Money;
  sign: 1 | -1 | 0;
  /** Money that has not come yet. */
  expected?: boolean;
  addTips?: boolean;
  edit: Editing;
}

/** What a shift adds to this month: pay plus tips when they share a currency (only tips when the pay comes next month). */
function shiftTotal(s: Shift, w?: Workplace): Money {
  const pay = paysNextMonth(w) ? { ...shiftPay(s), amountMinor: 0 } : shiftPay(s);
  const tips = [s.cardTips, s.cashTips].filter((t) => t.amountMinor !== 0);
  const currency = pay.amountMinor === 0 && tips.length > 0 ? tips[0].currency : pay.currency;
  return { currency, amountMinor: pay.amountMinor + tips.filter((t) => t.currency === currency).reduce((n, t) => n + t.amountMinor, 0) };
}

function shiftRow(s: Shift, ledger: Ledger, month: string): Row {
  const w = ledger.workplaces.find((p) => p.id === s.workplaceId);
  const total = shiftTotal(s, w);
  const later = paysNextMonth(w);
  const hasTips = s.cardTips.amountMinor + s.cashTips.amountMinor > 0;
  const times = s.startedAt && s.endedAt ? `${localTime(s.startedAt)}–${localTime(s.endedAt)}, ` : '';
  return {
    id: s.id,
    date: s.date,
    avatar: <PlaceAvatar id={s.workplaceId} places={ledger.workplaces} />,
    title: `${w?.name ?? 'Deleted restaurant'} ${later && hasTips ? 'tips' : 'shift'}`,
    sub: `${times}${s.hours} h`,
    detail: later ? `pay ~${formatDay(expectedPayDate(w, month)!)}` : undefined,
    amount: total.amountMinor === 0 ? undefined : total,
    sign: 1,
    addTips: s.tipsPending,
    edit: s.tipsPending ? { kind: 'tips', entry: s } : { kind: 'shift', entry: s },
  };
}

export function MonthView({
  ledger,
  onEdit,
  month,
  setMonth,
  onReport,
  onSettings,
  onTipsToAdd,
}: {
  ledger: Ledger;
  onEdit: (e: Editing) => void;
  month: string;
  setMonth: (m: string) => void;
  onReport: () => void;
  onSettings: () => void;
  onTipsToAdd: () => void;
}) {
  const [currency] = useReportCurrency();
  const { summary: s, balance, opening, error } = useMonthData(ledger, month, currency);
  const label = useMonthLabel(month);
  const today = todayIso();
  const isCurrent = month === today.slice(0, 7);
  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const openingEntry = ledger.balances.find((b) => b.date === openingDate(month));
  /** A balance entered in the middle of this month, which the balance counts from. */
  const midMonth = balance?.from && balance.from.date !== openingDate(month) && inMonth(balance.from.date, month) ? balance.from : undefined;

  const rows: Row[] = [
    ...ledger.shifts.filter((x) => inMonth(x.date, month)).map((x) => shiftRow(x, ledger, month)),
    // Hourly pay from restaurants that pay next month: last month's hours, expected or came this month.
    ...(s?.byWorkplace ?? [])
      .filter((w) => paysNextMonth(places.get(w.workplaceId)) && w.pay.amountMinor > 0)
      .map((w): Row => ({
        id: `pay-${w.workplaceId}`,
        date: w.receivedDate ?? w.expectedDate ?? `${month}-01`,
        avatar: <PlaceAvatar id={w.workplaceId} places={ledger.workplaces} />,
        title: `${w.name} pay`,
        sub: `${monthName(w.payFor, false)} hours, ${w.received ? 'came' : 'expected'}${w.advanceTaken.amountMinor > 0 ? ' after avans' : ''}`,
        amount: w.pay,
        sign: 1,
        expected: !w.received,
        edit: { kind: 'actualPay', workplaceId: w.workplaceId, month: w.payFor },
      })),
    ...(ledger.advances ?? []).filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id,
      date: x.date,
      avatar: <PlaceAvatar id={x.workplaceId} places={ledger.workplaces} />,
      title: `${places.get(x.workplaceId)?.name ?? 'Restaurant'} avans`,
      sub: x.alreadyCounted ? `off ${monthName(x.month, false)} pay, not added` : `part of ${monthName(x.month, false)} pay`,
      amount: x.amount,
      sign: x.alreadyCounted ? 0 : 1,
      edit: { kind: 'advance', entry: x },
    })),
    ...ledger.income.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id,
      date: x.date,
      avatar: <CategoryAvatar name={x.category ?? ''} kind="income" />,
      title: x.description || x.category || 'Income',
      sub: x.description && x.category ? x.category : 'Income',
      amount: x.amount,
      sign: 1,
      edit: { kind: 'income', entry: x },
    })),
    ...ledger.expenses.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id,
      date: x.date,
      avatar: <CategoryAvatar name={x.category} kind="expense" />,
      title: x.category,
      sub: x.description || 'Expense',
      amount: x.amount,
      sign: -1,
      edit: { kind: 'expense', entry: x },
    })),
    ...ledger.balances.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id,
      date: x.date,
      avatar: <IconAvatar name="coin" />,
      title: 'Balance set',
      sub: x.note,
      amount: x.amount,
      sign: 0,
      edit: { kind: 'balance', entry: x },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const converted = useConverted(
    rows.flatMap((r) => (r.amount ? [{ id: r.id, date: r.date, amount: r.amount }] : [])),
    currency,
  );

  const days = [...new Set(rows.map((r) => r.date))];
  const groups = days.slice(0, RECENT_DAYS).map((d) => ({
    title: d === today ? `Today, ${formatDay(d)}` : formatDate(d),
    showDate: false,
    rows: rows.filter((r) => r.date === d),
  }));
  const older = rows.filter((r) => days.indexOf(r.date) >= RECENT_DAYS);
  if (older.length > 0) groups.push({ title: 'Earlier', showDate: true, rows: older });

  return (
    <>
      <header className="hero">
        <div className="hero-top">
          <MonthNav as="h1" label={label} onStep={(n) => setMonth(shiftMonth(month, n))} />
          <button className="round-btn on-blue" aria-label="Settings" onClick={onSettings}>
            <Icon name="sliders" />
          </button>
        </div>
        <div className="hero-balance">
          <button onClick={() => onEdit({ kind: 'balance' })} aria-label={`Balance ${fmt(balance?.balance)}. Tap to correct it`}>
            <span>{isCurrent ? 'Balance now' : month < today.slice(0, 7) ? 'Balance at end of month' : 'Balance'}</span>
            <strong>{fmt(balance?.balance)}</strong>
          </button>
          <button className="hero-sub" onClick={() => onEdit({ kind: 'balance', entry: openingEntry, openingMonth: month })}>
            {opening?.from ? `${fmt(opening.balance)} at start of month` : 'Set opening balance'}
          </button>
        </div>
        <ShiftTimer ledger={ledger} onEdit={onEdit} onReport={onReport} />
      </header>

      <div className="view">
        {error && <p className="banner">{error}</p>}
        {isCurrent && <NeedsAttention ledger={ledger} onEdit={onEdit} onTipsToAdd={onTipsToAdd} />}
        {isCurrent && <PayslipNudge ledger={ledger} onEdit={onEdit} />}
        <TotalsCard summary={s} />

        <h2 className="section-head">Activity</h2>
        {rows.length === 0 && <p className="empty muted">Nothing this month yet. Start a shift, or add income or an expense above.</p>}
        {groups.map((g) => (
          <section key={g.title} className="day-group">
            <h3>{g.title}</h3>
            <ul className="entries">
              {g.rows.map((r) => (
                <li key={r.id}>
                  <ActivityRow row={r} showDate={g.showDate} converted={converted.get(r.id)} onEdit={onEdit} />
                </li>
              ))}
            </ul>
          </section>
        ))}

        {balance && (
          <>
            <h2 className="section-head">How the balance adds up</h2>
            <section className="card">
              <BalanceLines
                balance={balance}
                startLabel={
                  balance.from ? (balance.from.date === openingDate(month) ? 'Start of month' : `Balance on ${formatDate(balance.from.date)}`) : 'No balance set yet'
                }
                endLabel={isCurrent ? 'Balance now' : 'Balance'}
              />
              <p className="muted small lines-note">
                Counts entries after {balance.from ? formatDate(balance.from.date) : 'the start'} up to {formatDate(balance.asOf)}. Hourly pay is added
                only when you tap Came and enter the exact amount{s && s.expectedPay.amountMinor > 0 ? ` (${fmt(s.expectedPay)} not came yet)` : ''}.
              </p>
              {midMonth && (
                <button className="link-btn small" onClick={() => onEdit({ kind: 'balance', entry: midMonth })}>
                  Edit or delete the balance from {formatDate(midMonth.date)}
                </button>
              )}
            </section>
          </>
        )}
      </div>
    </>
  );
}

function ActivityRow({ row: r, showDate, converted, onEdit }: { row: Row; showDate: boolean; converted?: Money; onEdit: (e: Editing) => void }) {
  const sign = r.sign < 0 ? '−' : r.sign > 0 && !r.expected ? '+' : '';
  return (
    <button className="entry" onClick={() => onEdit(r.edit)}>
      {r.avatar}
      <span className="entry-main">
        <span className="entry-title">{r.title}</span>
        <span className="muted small">{[showDate && formatDate(r.date), r.sub, !showDate && r.detail].filter(Boolean).join(' · ')}</span>
      </span>
      <span className="entry-end">
        {r.amount && (
          <span className={`entry-amount${r.expected || r.sign === 0 ? ' muted' : r.sign > 0 ? ' pos' : ''}`}>
            {sign}
            {formatMoney(converted ?? r.amount)}
          </span>
        )}
        {converted && r.amount && <span className="muted small">{formatMoney(r.amount)}</span>}
        {r.addTips && <span className="pill">Add tips</span>}
        {!r.amount && !r.addTips && <span className="muted small">no tips</span>}
      </span>
    </button>
  );
}
