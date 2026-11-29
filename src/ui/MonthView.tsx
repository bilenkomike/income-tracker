import { useState } from 'react';
import { formatMoney, inMonth, shiftPay, todayIso, type Ledger, type Money, type Shift } from '../domain';
import type { Editing } from './forms';
import { formatDate, shiftMonth, useMonthData, useMonthLabel, useReportCurrency } from './hooks';

const fmt = (m?: Money) => (m ? formatMoney(m) : '…');

/** Pay plus tips when they share a currency, otherwise just the pay. */
function shiftTotal(s: Shift): Money {
  const pay = shiftPay(s);
  const tips = [s.cardTips, s.cashTips].filter((t) => t.currency === pay.currency);
  return { ...pay, amountMinor: pay.amountMinor + tips.reduce((n, t) => n + t.amountMinor, 0) };
}

export function MonthView({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const [month, setMonth] = useState(todayIso().slice(0, 7));
  const [currency] = useReportCurrency();
  const { summary: s, balance, error } = useMonthData(ledger, month, currency);
  const label = useMonthLabel(month);
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));

  type Row = { id: string; date: string; title: string; sub?: string; amount: Money; sign: 1 | -1 | 0; edit: Editing };
  const rows: Row[] = [
    ...ledger.shifts.filter((x) => inMonth(x.date, month)).map((x): Row => {
      const tips = [x.cardTips.amountMinor && `card ${formatMoney(x.cardTips)}`, x.cashTips.amountMinor && `cash ${formatMoney(x.cashTips)}`]
        .filter(Boolean)
        .join(' · ');
      return {
        id: x.id,
        date: x.date,
        title: names.get(x.workplaceId) ?? 'Shift',
        sub: `${x.hours} h × ${formatMoney(x.hourlyRate)}${tips ? ` · tips ${tips}` : ''}`,
        amount: shiftTotal(x),
        sign: 1,
        edit: { kind: 'shift', entry: x },
      };
    }),
    ...ledger.income.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id, date: x.date, title: x.description || 'Income', amount: x.amount, sign: 1, edit: { kind: 'income', entry: x },
    })),
    ...ledger.expenses.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id, date: x.date, title: x.category, sub: x.description, amount: x.amount, sign: -1, edit: { kind: 'expense', entry: x },
    })),
    ...ledger.balances.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id, date: x.date, title: 'Balance set', sub: x.note, amount: x.amount, sign: 0, edit: { kind: 'balance', entry: x },
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  const isEmpty = rows.length === 0;
  const categories = s ? Object.entries(s.expensesByCategory).sort((a, b) => b[1].amountMinor - a[1].amountMinor) : [];

  return (
    <div className="view">
      <header className="month-head">
        <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
          ‹
        </button>
        <h1>{label}</h1>
        <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
          ›
        </button>
      </header>

      {error && <p className="banner">{error}</p>}

      <section className="card balance-card" onClick={() => onEdit({ kind: 'balance' })}>
        <span className="muted">Balance{balance?.from ? '' : ' (tap to set your starting balance)'}</span>
        <strong className="big">{fmt(balance?.balance)}</strong>
        {balance?.from && (
          <span className="muted small">
            From {fmt(balance.starting)} on {formatDate(balance.from.date)}
          </span>
        )}
      </section>

      <section className="totals">
        <div className="card">
          <span className="muted">Income</span>
          <strong className="pos">{fmt(s?.totalIncome)}</strong>
        </div>
        <div className="card">
          <span className="muted">Expenses</span>
          <strong className="neg">{fmt(s?.expenses)}</strong>
        </div>
        <div className="card">
          <span className="muted">Net</span>
          <strong className={s && s.net.amountMinor < 0 ? 'neg' : 'pos'}>{fmt(s?.net)}</strong>
        </div>
      </section>

      {s && (s.hours > 0 || s.otherIncome.amountMinor > 0) && (
        <section className="card">
          <h3>Income</h3>
          <dl className="lines">
            <dt>Hourly pay ({s.hours} h)</dt>
            <dd>{fmt(s.shiftPay)}</dd>
            <dt>Card tips</dt>
            <dd>{fmt(s.cardTips)}</dd>
            <dt>Cash tips</dt>
            <dd>{fmt(s.cashTips)}</dd>
            <dt>Other income</dt>
            <dd>{fmt(s.otherIncome)}</dd>
          </dl>
          {s.byWorkplace.length > 0 && (
            <>
              <h4>By restaurant</h4>
              <dl className="lines">
                {s.byWorkplace.map((w) => (
                  <div key={w.workplaceId} className="line-group">
                    <dt>
                      {w.name}
                      <span className="muted small">
                        {' '}
                        {w.shifts} {w.shifts === 1 ? 'shift' : 'shifts'} · {Math.round(w.hours * 100) / 100} h · tips {fmt({ ...w.cardTips, amountMinor: w.cardTips.amountMinor + w.cashTips.amountMinor })}
                      </span>
                    </dt>
                    <dd>{fmt(w.total)}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>
      )}

      {categories.length > 0 && (
        <section className="card">
          <h3>Expenses by category</h3>
          <dl className="lines">
            {categories.map(([cat, m]) => (
              <div key={cat} className="line-group">
                <dt>{cat}</dt>
                <dd>{fmt(m)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section>
        <h3 className="section-title">Entries</h3>
        {isEmpty ? (
          <p className="empty muted">Nothing this month yet. Tap + to add a shift, income or expense.</p>
        ) : (
          <ul className="entries">
            {rows.map((r) => (
              <li key={r.id}>
                <button className="entry" onClick={() => onEdit(r.edit)}>
                  <span className="entry-main">
                    <span>{r.title}</span>
                    <span className="muted small">
                      {formatDate(r.date)}
                      {r.sub ? ` · ${r.sub}` : ''}
                    </span>
                  </span>
                  <span className={r.sign > 0 ? 'pos' : r.sign < 0 ? 'neg' : 'muted'}>
                    {r.sign < 0 ? '−' : r.sign > 0 ? '+' : ''}
                    {formatMoney(r.amount)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
