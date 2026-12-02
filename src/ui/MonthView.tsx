import {
  expectedPayDate,
  formatMoney,
  inMonth,
  openingDate,
  paysNextMonth,
  shiftPay,
  todayIso,
  type Ledger,
  type Money,
  type Shift,
  type Workplace,
} from '../domain';
import type { Editing } from './forms';
import { ShiftTimer, TipsPending } from './ShiftTimer';
import { PayExpected, PayslipNudge } from './PayslipNudge';
import { formatDate, monthName, shiftMonth, useMonthData, useMonthLabel, useReportCurrency } from './hooks';

const fmt = (m?: Money) => (m ? formatMoney(m) : '…');

/** What a shift adds to this month: pay plus tips when they share a currency (only tips when the pay comes next month). */
function shiftTotal(s: Shift, w?: Workplace): Money {
  const pay = paysNextMonth(w) ? { ...shiftPay(s), amountMinor: 0 } : shiftPay(s);
  const tips = [s.cardTips, s.cashTips].filter((t) => t.currency === pay.currency);
  return { ...pay, amountMinor: pay.amountMinor + tips.reduce((n, t) => n + t.amountMinor, 0) };
}

export function MonthView({
  ledger,
  onEdit,
  month,
  setMonth,
  onReport,
}: {
  ledger: Ledger;
  onEdit: (e: Editing) => void;
  month: string;
  setMonth: (m: string) => void;
  onReport: () => void;
}) {
  const [currency] = useReportCurrency();
  const { summary: s, balance, opening, error } = useMonthData(ledger, month, currency);
  const label = useMonthLabel(month);
  const isCurrent = month === todayIso().slice(0, 7);
  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  const openingEntry = ledger.balances.find((b) => b.date === openingDate(month));
  const editOpening = () => onEdit({ kind: 'balance', entry: openingEntry, openingMonth: month });

  type Row = { id: string; date: string; title: string; sub?: string; amount: Money; sign: 1 | -1 | 0; edit: Editing };
  const rows: Row[] = [
    ...ledger.shifts.filter((x) => inMonth(x.date, month)).map((x): Row => {
      const w = places.get(x.workplaceId);
      const payLater = paysNextMonth(w) ? ` · pay ~${formatDate(expectedPayDate(w, month)!)}` : '';
      const tips = [x.cardTips.amountMinor && `card ${formatMoney(x.cardTips)}`, x.cashTips.amountMinor && `cash ${formatMoney(x.cashTips)}`]
        .filter(Boolean)
        .join(' · ');
      return {
        id: x.id,
        date: x.date,
        title: names.get(x.workplaceId) ?? 'Shift',
        sub: `${x.hours} h × ${formatMoney(x.hourlyRate)}${payLater}${tips ? ` · tips ${tips}` : x.tipsPending ? ' · tips to add' : ''}`,
        amount: shiftTotal(x, w),
        sign: 1,
        edit: x.tipsPending ? { kind: 'tips', entry: x } : { kind: 'shift', entry: x },
      };
    }),
    // Hourly pay from restaurants that pay next month: last month's hours, expected or came this month.
    ...(s?.byWorkplace ?? [])
      .filter((w) => paysNextMonth(places.get(w.workplaceId)) && w.pay.amountMinor > 0)
      .map((w): Row => ({
        id: `pay-${w.workplaceId}`,
        date: w.receivedDate ?? w.expectedDate ?? `${month}-01`,
        title: `${w.name} pay · ${monthName(w.payFor, false)} hours`,
        sub: w.received ? 'came' : 'expected, estimated · tap when it came',
        amount: w.pay,
        sign: 1,
        edit: { kind: 'actualPay', workplaceId: w.workplaceId, month: w.payFor },
      })),
    ...ledger.income.filter((x) => inMonth(x.date, month)).map((x): Row => ({
      id: x.id,
      date: x.date,
      title: x.description || x.category || 'Income',
      sub: x.description ? x.category : undefined,
      amount: x.amount,
      sign: 1,
      edit: { kind: 'income', entry: x },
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

      <ShiftTimer ledger={ledger} onEdit={onEdit} onlyWhenRunning={!isCurrent} />
      {isCurrent && <TipsPending ledger={ledger} onEdit={onEdit} />}
      {isCurrent && <PayExpected ledger={ledger} onEdit={onEdit} />}
      {isCurrent && <PayslipNudge ledger={ledger} onEdit={onEdit} />}

      <section className="balance-split">
        <button className="card" onClick={editOpening}>
          <span className="muted small">Start of month</span>
          {opening?.from ? (
            <strong className="big">{fmt(opening.balance)}</strong>
          ) : (
            <span className="link">Set opening balance</span>
          )}
          <span className="muted small">{openingEntry ? 'entered' : opening?.from ? `from ${formatDate(opening.from.date)}` : 'not entered yet'}</span>
        </button>
        <button className="card" onClick={() => onEdit({ kind: 'balance' })}>
          <span className="muted small">{isCurrent ? 'Balance now' : month < todayIso().slice(0, 7) ? 'End of month' : 'Balance'}</span>
          <strong className="big">{fmt(balance?.balance)}</strong>
          <span className="muted small">
            {balance?.from && balance.from.date !== openingDate(month) && inMonth(balance.from.date, month)
              ? `from the balance set on ${formatDate(balance.from.date)}`
              : s && s.expectedPay.amountMinor > 0
                ? `+ ${fmt(s.expectedPay)} pay expected`
                : balance?.from
                  ? 'tap to correct'
                  : 'no balance entered yet'}
          </span>
        </button>
      </section>

      {balance && (
        <details className="card breakdown">
          <summary>How the balance adds up</summary>
          <dl className="lines">
            <dt>
              {balance.from
                ? balance.from.date === openingDate(month)
                  ? 'Start of month'
                  : `Balance you set on ${formatDate(balance.from.date)}`
                : 'No balance set yet'}
            </dt>
            <dd>{fmt(balance.starting)}</dd>
            <dt>+ Tips</dt>
            <dd>{fmt(balance.tipsSince)}</dd>
            <dt>+ Hourly pay that came</dt>
            <dd>{fmt(balance.payReceivedSince)}</dd>
            <dt>+ Other income</dt>
            <dd>{fmt(balance.otherIncomeSince)}</dd>
            <dt>− Expenses</dt>
            <dd>{fmt(balance.expensesSince)}</dd>
            <dt className="total">= {isCurrent ? 'Balance now' : 'Balance'}</dt>
            <dd className="total">{fmt(balance.balance)}</dd>
          </dl>
          <p className="muted small" style={{ marginTop: 8 }}>
            Counts entries after {balance.from ? formatDate(balance.from.date) : 'the start'} up to {formatDate(balance.asOf)}. Hourly pay is added only
            when you tap Came and enter the exact amount
            {s && s.expectedPay.amountMinor > 0 ? ` (${fmt(s.expectedPay)} not came yet)` : ''}.
            {balance.from && balance.from.date !== openingDate(month) && inMonth(balance.from.date, month) && (
              <>
                {' '}
                <button className="link-btn small" onClick={() => onEdit({ kind: 'balance', entry: balance.from })}>
                  Edit or delete the balance from {formatDate(balance.from.date)}
                </button>
              </>
            )}
          </p>
        </details>
      )}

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

      {s && (s.hours > 0 || s.totalIncome.amountMinor > 0 || s.byWorkplace.length > 0) && (
        <section className="card">
          <h3>Income</h3>
          <dl className="lines">
            <dt>
              Hourly pay
              {s.byWorkplace.some((w) => w.pay.amountMinor > 0 && !w.received) && (
                <span className="muted small"> {s.receivedPay.amountMinor > 0 ? 'partly estimated' : 'estimated'}</span>
              )}
            </dt>
            <dd>{fmt(s.shiftPay)}</dd>
            <dt>Card tips</dt>
            <dd>{fmt(s.cardTips)}</dd>
            <dt>Cash tips</dt>
            <dd>{fmt(s.cashTips)}</dd>
            {Object.entries(s.incomeByCategory)
              .sort((a, b) => b[1].amountMinor - a[1].amountMinor)
              .map(([cat, m]) => (
                <div key={cat} className="line-group">
                  <dt>{cat}</dt>
                  <dd>{fmt(m)}</dd>
                </div>
              ))}
          </dl>
          {s.laterPay.amountMinor > 0 && (
            <p className="muted small" style={{ marginTop: 8 }}>
              Pay for this month's hours at restaurants that pay next month: about {fmt(s.laterPay)}, counted next month.
            </p>
          )}
          {s.byWorkplace.length > 0 && (
            <>
              <h4>By restaurant</h4>
              <ul className="places">
                {s.byWorkplace.map((w) => (
                  <li key={w.workplaceId}>
                    <button
                      className="place-row"
                      onClick={() => onEdit({ kind: 'actualPay', workplaceId: w.workplaceId, month: w.payFor, estimate: w.estimatedPay })}
                    >
                      <span className="place-name">
                        <span>{w.name}</span>
                        <span className="muted small">
                          {w.shifts} {w.shifts === 1 ? 'shift' : 'shifts'} · {w.hours} h · tips {fmt({ ...w.cardTips, amountMinor: w.cardTips.amountMinor + w.cashTips.amountMinor })}
                        </span>
                      </span>
                      <span className="place-total">{fmt(w.total)}</span>
                      <span className="place-pay small">
                        {(w.actualPay || w.estimatedPay.amountMinor > 0) && w.payFor !== month && (
                          <span className="muted">{monthName(w.payFor, false)} hours: </span>
                        )}
                        {!w.actualPay && w.estimatedPay.amountMinor === 0 ? null : w.actualPay ? (
                          <>
                            <span className="muted">Pay: est. {fmt(w.estimatedPay)} → came {fmt(w.actualPay)}</span>
                            <span className={w.difference!.amountMinor < 0 ? 'neg' : 'pos'}>
                              {' '}
                              {w.difference!.amountMinor === 0 ? '±0' : `${w.difference!.amountMinor > 0 ? '+' : '−'}${formatMoney({ ...w.difference!, amountMinor: Math.abs(w.difference!.amountMinor) })}`}
                              {w.estimatedPay.amountMinor > 0 && w.difference!.amountMinor !== 0 &&
                                ` (${w.difference!.amountMinor > 0 ? '+' : ''}${((w.difference!.amountMinor / w.estimatedPay.amountMinor) * 100).toFixed(1)}%)`}
                            </span>
                          </>
                        ) : (
                          <span className="muted">
                            Pay est. {fmt(w.estimatedPay)}
                            {w.expectedDate && ` ~${formatDate(w.expectedDate)}`} ·{' '}
                            <span className="link">{w.expectedDate ? 'Came' : 'Enter actual pay'}</span>
                          </span>
                        )}
                        {w.laterPay && (
                          <span className="muted">
                            {(w.actualPay || w.estimatedPay.amountMinor > 0) && <br />}
                            This month's {w.hours} h: est. {fmt(w.laterPay)}, expected ~{formatDate(w.laterPayDate!)}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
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

      <button className="btn" onClick={onReport}>
        {month < todayIso().slice(0, 7) ? 'Month report' : 'Month report so far'} ›
      </button>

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
