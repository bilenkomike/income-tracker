import { advancesFor, expectedPay, formatMoney, inMonth, payLeft, paysNextMonth, shiftPay, shiftsAwaitingTips, sumSame, todayIso, type Ledger } from '../domain';
import { Icon, PlaceAvatar } from './bits';
import type { Editing } from './forms';
import { formatDate, formatDay, monthName, shiftMonth } from './hooks';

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

/** What needs doing on Home: pay that should have come (each with a "Came" button) and shifts without tips. */
export function NeedsAttention({ ledger, onEdit, onTipsToAdd }: { ledger: Ledger; onEdit: (e: Editing) => void; onTipsToAdd: () => void }) {
  const today = todayIso();
  const thisMonth = today.slice(0, 7);
  const due = expectedPay(ledger).filter((e) => e.date.slice(0, 7) <= thisMonth);
  const noTips = shiftsAwaitingTips(ledger.shifts);
  if (due.length === 0 && noTips.length === 0) return null;
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  return (
    <section className="card flush" aria-label="To do">
      <ul className="rows">
        {due.map((e) => {
          const hours = Math.round(e.shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100;
          const advances = advancesFor(ledger, e.workplaceId, e.workMonth);
          const est = payLeft(sumSame(e.shifts.map(shiftPay)), advances);
          return (
            <li key={`${e.workplaceId}-${e.workMonth}`} className="entry static">
              <PlaceAvatar id={e.workplaceId} places={ledger.workplaces} />
              <span className="entry-main">
                <span className="entry-title">{names.get(e.workplaceId) ?? 'Restaurant'} pay</span>
                <span className="muted small">
                  {est ? `Est. ${formatMoney(est)}` : `${hours} h`}, due ~{formatDay(e.date)}
                </span>
                <span className="muted small">
                  {monthName(e.workMonth, false)}, {hours} h{advances.length > 0 && ', avans taken off'}
                </span>
              </span>
              <button className="btn primary came-btn" onClick={() => onEdit({ kind: 'actualPay', workplaceId: e.workplaceId, month: e.workMonth })}>
                Came
              </button>
            </li>
          );
        })}
      </ul>
      {noTips.length > 0 && (
        <button className="notice" onClick={() => (noTips.length === 1 ? onEdit({ kind: 'tips', entry: noTips[0] }) : onTipsToAdd())}>
          <Icon name="coin" />
          <span className="grow">{noTips.length === 1 ? `Add tips from ${formatDate(noTips[0].date)}` : `${noTips.length} shifts are missing tips`}</span>
          <Icon name="right" size={20} />
        </button>
      )}
    </section>
  );
}
