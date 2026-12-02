import { formatMoney, paysNextMonth, todayIso, type Ledger, type Money } from '../domain';
import type { Editing } from './forms';
import { formatDate, monthName, shiftMonth, useMonthData, useMonthLabel, useReportCurrency } from './hooks';

const fmt = (m?: Money) => (m ? formatMoney(m) : '…');
const signed = (m: Money) => `${m.amountMinor < 0 ? '−' : m.amountMinor > 0 ? '+' : ''}${formatMoney({ ...m, amountMinor: Math.abs(m.amountMinor) })}`;
const byAmount = (r: Record<string, Money>) => Object.entries(r).sort((a, b) => b[1].amountMinor - a[1].amountMinor);

/** End-of-month report: opening balance, income (pay came vs expected, tips, other), expenses by category, closing balance. */
export function ReportView({
  ledger,
  month,
  setMonth,
  onEdit,
}: {
  ledger: Ledger;
  month: string;
  setMonth: (m: string) => void;
  onEdit: (e: Editing) => void;
}) {
  const [currency] = useReportCurrency();
  const { summary: s, balance, opening, error } = useMonthData(ledger, month, currency);
  const label = useMonthLabel(month);
  const thisMonth = todayIso().slice(0, 7);
  const ended = month < thisMonth;
  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const tips = s && { amountMinor: s.cardTips.amountMinor + s.cashTips.amountMinor, currency: s.currency };
  const expectedLeft = s && s.expectedPay.amountMinor > 0;

  return (
    <div className="view report">
      <header className="month-head">
        <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(shiftMonth(month, -1))}>
          ‹
        </button>
        <h1>Report · {label}</h1>
        <button className="icon-btn" aria-label="Next month" onClick={() => setMonth(shiftMonth(month, 1))}>
          ›
        </button>
      </header>
      {error && <p className="banner">{error}</p>}
      {!ended && <p className="banner">{month === thisMonth ? 'The month is not over yet: this is the report so far.' : 'This month has not started yet.'}</p>}

      <section className="card">
        <h3>Balance</h3>
        <dl className="lines">
          <dt>Start of month</dt>
          <dd>
            {opening?.from ? (
              fmt(opening.balance)
            ) : (
              <button className="link-btn" onClick={() => onEdit({ kind: 'balance', openingMonth: month })}>
                Set
              </button>
            )}
          </dd>
          <dt>Income</dt>
          <dd className="pos">{s && `+${fmt(s.totalIncome)}`}</dd>
          <dt>Expenses</dt>
          <dd className="neg">{s && `−${fmt(s.expenses)}`}</dd>
          <dt className="total">Net for the month</dt>
          <dd className={`total ${s && s.net.amountMinor < 0 ? 'neg' : 'pos'}`}>{s && signed(s.net)}</dd>
          <dt className="total">{ended ? 'End of month' : 'Balance now'}</dt>
          <dd className="total">{fmt(balance?.balance)}</dd>
          {expectedLeft && (
            <>
              <dt className="sub">Pay still expected (not in the balance yet)</dt>
              <dd className="sub">{fmt(s.expectedPay)}</dd>
            </>
          )}
        </dl>
      </section>

      {s && (
        <section className="card">
          <h3>Income · {fmt(s.totalIncome)}</h3>
          <dl className="lines">
            <dt>Hourly pay</dt>
            <dd>{fmt(s.shiftPay)}</dd>
            {s.byWorkplace
              .filter((w) => w.pay.amountMinor > 0)
              .map((w) => (
                <div key={w.workplaceId} className="line-group">
                  <dt className="sub">
                    {w.name}
                    {w.payFor !== month && ` · ${monthName(w.payFor, false)} hours`}
                    {w.received ? (
                      <span className="tag ok">came{w.receivedDate ? ` ${formatDate(w.receivedDate)}` : ''}</span>
                    ) : paysNextMonth(places.get(w.workplaceId)) ? (
                      <span className="tag">expected ~{formatDate(w.expectedDate!)}</span>
                    ) : (
                      <span className="tag">estimate</span>
                    )}
                    {w.difference && w.difference.amountMinor !== 0 && (
                      <span className={w.difference.amountMinor < 0 ? 'neg' : 'pos'}> {signed(w.difference)} vs est.</span>
                    )}
                  </dt>
                  <dd className="sub">{fmt(w.pay)}</dd>
                </div>
              ))}
            <dt>Tips</dt>
            <dd>{fmt(tips)}</dd>
            <dt className="sub">Card</dt>
            <dd className="sub">{fmt(s.cardTips)}</dd>
            <dt className="sub">Cash</dt>
            <dd className="sub">{fmt(s.cashTips)}</dd>
            {s.byWorkplace
              .filter((w) => w.cardTips.amountMinor + w.cashTips.amountMinor > 0)
              .map((w) => (
                <div key={w.workplaceId} className="line-group">
                  <dt className="sub">
                    {w.name} · {w.shifts} {w.shifts === 1 ? 'shift' : 'shifts'}, {w.hours} h
                  </dt>
                  <dd className="sub">{fmt({ ...w.cardTips, amountMinor: w.cardTips.amountMinor + w.cashTips.amountMinor })}</dd>
                </div>
              ))}
            {s.otherIncome.amountMinor > 0 && (
              <>
                <dt>Other income</dt>
                <dd>{fmt(s.otherIncome)}</dd>
                {byAmount(s.incomeByCategory).map(([cat, m]) => (
                  <div key={cat} className="line-group">
                    <dt className="sub">{cat}</dt>
                    <dd className="sub">{fmt(m)}</dd>
                  </div>
                ))}
              </>
            )}
          </dl>
          {s.laterPay.amountMinor > 0 && (
            <p className="muted small" style={{ marginTop: 8 }}>
              Not included: about {fmt(s.laterPay)} pay for this month's hours, counted in {monthName(shiftMonth(month, 1), false)}.
            </p>
          )}
        </section>
      )}

      {s && (
        <section className="card">
          <h3>Expenses · {fmt(s.expenses)}</h3>
          {s.expenses.amountMinor === 0 ? (
            <p className="muted">No expenses.</p>
          ) : (
            <dl className="lines">
              {byAmount(s.expensesByCategory).map(([cat, m]) => (
                <div key={cat} className="line-group">
                  <dt>
                    {cat} <span className="muted small">{Math.round((m.amountMinor / s.expenses.amountMinor) * 100)}%</span>
                  </dt>
                  <dd>{fmt(m)}</dd>
                </div>
              ))}
            </dl>
          )}
        </section>
      )}

      <div className="report-actions">
        <button className="btn" onClick={() => window.print()}>
          Print or save as PDF
        </button>
      </div>
    </div>
  );
}
