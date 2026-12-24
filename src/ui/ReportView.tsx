import { formatMoney, openingDate, paysNextMonth, todayIso, type Ledger, type Money } from '../domain';
import { BalanceLines, CategoryAvatar, Icon, MonthNav, TotalsCard } from './bits';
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
  onBack,
}: {
  ledger: Ledger;
  month: string;
  setMonth: (m: string) => void;
  onEdit: (e: Editing) => void;
  onBack: () => void;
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
      <header className="view-head">
        <button className="round-btn back" aria-label="Back to Home" onClick={onBack}>
          <Icon name="left" size={26} />
        </button>
        <h1 className="grow">Month report</h1>
      </header>
      <MonthNav label={label} onStep={(n) => setMonth(shiftMonth(month, n))} />
      {error && <p className="banner">{error}</p>}
      {!ended && <p className="banner">{month === thisMonth ? 'The month is not over yet: this is the report so far.' : 'This month has not started yet.'}</p>}

      {balance && (
        <section className="card">
          <BalanceLines
            balance={balance}
            startLabel={
              balance.from ? (balance.from.date === openingDate(month) ? 'Start of month' : `Balance on ${formatDate(balance.from.date)}`) : 'No balance set yet'
            }
            endLabel={ended ? 'End of month' : 'Balance now'}
          />
          {expectedLeft && <p className="muted small lines-note">{fmt(s.expectedPay)} of pay is still expected and not in the balance yet</p>}
          {!opening?.from && (
            <button className="link-btn small" onClick={() => onEdit({ kind: 'balance', openingMonth: month })}>
              Set opening balance
            </button>
          )}
        </section>
      )}

      <TotalsCard summary={s} />

      {s && (
        <section className="card">
          <h3>Income · {fmt(s.totalIncome)}</h3>
          <dl className="lines">
            <dt>Hourly pay</dt>
            <dd>{fmt(s.shiftPay)}</dd>
            {s.byWorkplace
              .filter((w) => w.advances.amountMinor > 0)
              .map((w) => (
                <div key={`avans-${w.workplaceId}`} className="line-group">
                  <dt className="sub">
                    {w.name} · avans<span className="tag ok">came</span>
                  </dt>
                  <dd className="sub">{fmt(w.advances)}</dd>
                </div>
              ))}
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
                    {w.advanceTaken.amountMinor > 0 && <span> after {fmt(w.advanceTaken)} avans</span>}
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
          <h3>Where the money went · {fmt(s.expenses)}</h3>
          {s.expenses.amountMinor === 0 ? (
            <p className="muted">No expenses.</p>
          ) : (
            <ul className="bars">
              {byAmount(s.expensesByCategory).map(([cat, m], _, all) => (
                <li key={cat}>
                  <CategoryAvatar name={cat} kind="expense" />
                  <span className="bar-main">
                    <span className="bar-label">
                      <span>
                        {cat} <span className="muted small">{Math.round((m.amountMinor / s.expenses.amountMinor) * 100)}%</span>
                      </span>
                      <span>{fmt(m)}</span>
                    </span>
                    <span className="bar" aria-hidden="true">
                      <span style={{ width: `${Math.max(2, (m.amountMinor / all[0][1].amountMinor) * 100)}%` }} />
                    </span>
                  </span>
                </li>
              ))}
            </ul>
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
