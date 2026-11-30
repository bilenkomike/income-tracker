import { inMonth, todayIso, type Ledger } from '../domain';
import type { Editing } from './forms';
import { shiftMonth } from './hooks';

/**
 * Last month's restaurants that have shifts but no actual pay yet, so entering the payslip is one tap away.
 * Shown only in the first weeks of the month, which is when payslips arrive.
 */
export function PayslipNudge({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const today = todayIso();
  if (Number(today.slice(8, 10)) > 20) return null;
  const prev = shiftMonth(today.slice(0, 7), -1);
  const done = new Set((ledger.actualPay ?? []).filter((a) => a.month === prev).map((a) => a.workplaceId));
  const missing = [...new Set(ledger.shifts.filter((s) => inMonth(s.date, prev)).map((s) => s.workplaceId))].filter(
    (id) => !done.has(id),
  );
  if (missing.length === 0) return null;
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  const [y, m] = prev.split('-').map(Number);
  const monthName = new Intl.DateTimeFormat(undefined, { month: 'long' }).format(new Date(y, m - 1, 1));
  return (
    <section className="card nudge">
      <span>
        Got your {monthName} payslip? Enter the actual pay to see how close the estimate was.
      </span>
      <div className="chips">
        {missing.map((id) => (
          <button key={id} className="chip" onClick={() => onEdit({ kind: 'actualPay', workplaceId: id, month: prev })}>
            {names.get(id) ?? 'Restaurant'} ›
          </button>
        ))}
      </div>
    </section>
  );
}
