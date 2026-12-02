import { expectedPay, formatMoney, inMonth, paysNextMonth, shiftPay, todayIso, type Ledger } from '../domain';
import type { Editing } from './forms';
import { formatDate, monthName, shiftMonth } from './hooks';

/**
 * Last month's restaurants (that pay on the shift days) with shifts but no actual pay yet, so entering the payslip
 * is one tap away. Shown only in the first weeks of the month, which is when payslips arrive.
 */
export function PayslipNudge({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const today = todayIso();
  if (Number(today.slice(8, 10)) > 20) return null;
  const prev = shiftMonth(today.slice(0, 7), -1);
  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const done = new Set((ledger.actualPay ?? []).filter((a) => a.month === prev).map((a) => a.workplaceId));
  const missing = [...new Set(ledger.shifts.filter((s) => inMonth(s.date, prev)).map((s) => s.workplaceId))].filter(
    (id) => !done.has(id) && !paysNextMonth(places.get(id)),
  );
  if (missing.length === 0) return null;
  return (
    <section className="card nudge">
      <span>Got your {monthName(prev, false)} payslip? Enter the actual pay to see how close the estimate was.</span>
      <div className="chips">
        {missing.map((id) => (
          <button key={id} className="chip" onClick={() => onEdit({ kind: 'actualPay', workplaceId: id, month: prev })}>
            {places.get(id)?.name ?? 'Restaurant'} ›
          </button>
        ))}
      </div>
    </section>
  );
}

/** Hourly pay expected this month or overdue, from restaurants that pay next month, each with a "Came" button. */
export function PayExpected({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const due = expectedPay(ledger).filter((e) => e.date.slice(0, 7) <= thisMonth);
  if (due.length === 0) return null;
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  return (
    <section className="card expected">
      <h3>Pay expected</h3>
      <ul className="places">
        {due.map((e) => {
          const hours = Math.round(e.shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100;
          const sameCurrency = e.shifts.every((s) => s.hourlyRate.currency === e.shifts[0].hourlyRate.currency);
          const est = sameCurrency
            ? formatMoney({ amountMinor: e.shifts.reduce((n, s) => n + shiftPay(s).amountMinor, 0), currency: e.shifts[0].hourlyRate.currency })
            : undefined;
          const late = e.date < today;
          return (
            <li key={`${e.workplaceId}-${e.workMonth}`} className="expected-row">
              <span className="place-name">
                <span>
                  {names.get(e.workplaceId) ?? 'Restaurant'} · {monthName(e.workMonth, false)} hours
                </span>
                <span className={late ? 'small neg' : 'muted small'}>
                  {hours} h{est ? ` · est. ${est}` : ''} · {late ? 'expected' : 'around'} {formatDate(e.date)}
                </span>
              </span>
              <button className="btn primary came-btn" onClick={() => onEdit({ kind: 'actualPay', workplaceId: e.workplaceId, month: e.workMonth })}>
                Came
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
