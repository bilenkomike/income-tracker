import {
  formatMoney,
  localTime,
  shiftLog,
  shiftMonth,
  shiftPay,
  sumSame,
  type Ledger,
  type Money,
  type Shift,
} from '../domain';
import type { Editing } from './forms';
import { toShiftFilter, type ShiftsFilter } from './shiftsFilter';
import { formatDate, monthName } from './hooks';

const fmt = (m?: Money) => (m ? formatMoney(m) : 'mixed currencies');

function tipsText(s: Shift) {
  const parts = [s.cardTips.amountMinor && `card ${formatMoney(s.cardTips)}`, s.cashTips.amountMinor && `cash ${formatMoney(s.cashTips)}`].filter(Boolean);
  if (parts.length) return `tips ${parts.join(' + ')}`;
  return s.tipsPending ? 'tips to add' : '';
}

/** Every shift with its start, end and hours, filtered by restaurant and period. */
export function ShiftsView({
  ledger,
  filter: f,
  setFilter,
  onEdit,
}: {
  ledger: Ledger;
  filter: ShiftsFilter;
  setFilter: (f: ShiftsFilter) => void;
  onEdit: (e: Editing) => void;
}) {
  const set = (patch: Partial<ShiftsFilter>) => setFilter({ ...f, ...patch });
  const places = ledger.workplaces
    .filter((w) => !w.archived || ledger.shifts.some((s) => s.workplaceId === w.id))
    .sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.name.localeCompare(b.name));
  const name = (id: string) => ledger.workplaces.find((w) => w.id === id)?.name ?? 'Deleted restaurant';
  const log = shiftLog(ledger, toShiftFilter(f));
  const pendingCount = shiftLog(ledger, { ...toShiftFilter(f), tipsPending: true }).shifts.length;
  const tips = log.cardTips && log.cashTips ? sumSame([log.cardTips, log.cashTips].filter((t) => t.amountMinor !== 0)) : undefined;

  return (
    <div className="view">
      <header className="view-head">
        <h1>Shifts</h1>
        <button className="btn primary" onClick={() => onEdit({ kind: 'shift', workplaceId: f.workplaceId })}>
          Add
        </button>
      </header>

      {places.length > 1 && (
        <div className="chips filter-chips" role="group" aria-label="Restaurant">
          <button className={`chip${!f.workplaceId ? ' active' : ''}`} aria-pressed={!f.workplaceId} onClick={() => set({ workplaceId: undefined })}>
            All
          </button>
          {places.map((p) => (
            <button key={p.id} className={`chip${f.workplaceId === p.id ? ' active' : ''}`} aria-pressed={f.workplaceId === p.id} onClick={() => set({ workplaceId: p.id })}>
              {p.name}
            </button>
          ))}
        </div>
      )}

      <div className="segmented three" role="tablist" aria-label="Period">
        <button role="tab" aria-selected={f.period === 'month'} onClick={() => set({ period: 'month' })}>
          Month
        </button>
        <button role="tab" aria-selected={f.period === 'range'} onClick={() => set({ period: 'range' })}>
          Dates
        </button>
        <button role="tab" aria-selected={f.period === 'all'} onClick={() => set({ period: 'all' })}>
          All time
        </button>
      </div>

      {f.period === 'month' && (
        <div className="month-head">
          <button className="icon-btn" aria-label="Previous month" onClick={() => set({ month: shiftMonth(f.month, -1) })}>
            ‹
          </button>
          <h2 className="grow center">{monthName(f.month)}</h2>
          <button className="icon-btn" aria-label="Next month" onClick={() => set({ month: shiftMonth(f.month, 1) })}>
            ›
          </button>
        </div>
      )}
      {f.period === 'range' && (
        <div className="range-row">
          <label className="field">
            <span className="field-label">From</span>
            <input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label className="field">
            <span className="field-label">To</span>
            <input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} />
          </label>
        </div>
      )}

      {(pendingCount > 0 || f.tipsPending) && (
        <div className="chips">
          <button className={`chip${f.tipsPending ? ' active' : ''}`} aria-pressed={!!f.tipsPending} onClick={() => set({ tipsPending: !f.tipsPending })}>
            Only tips to add ({pendingCount})
          </button>
        </div>
      )}

      <section className="totals">
        <div className="card">
          <span className="muted">Shifts</span>
          <strong>{log.shifts.length}</strong>
        </div>
        <div className="card">
          <span className="muted">Hours</span>
          <strong>{log.hours} h</strong>
        </div>
        <div className="card">
          <span className="muted">Pay est.</span>
          <strong>{fmt(log.pay)}</strong>
        </div>
      </section>
      {log.shifts.length > 0 && (
        <p className="muted small shift-tips-line">
          Tips {fmt(tips)} (card {fmt(log.cardTips)} · cash {fmt(log.cashTips)})
          {log.timed < log.shifts.length && ` · ${log.shifts.length - log.timed} without start/end time`}
        </p>
      )}

      {log.shifts.length === 0 ? (
        <p className="empty muted">No shifts {f.period === 'all' ? 'yet' : 'in this period'}{f.workplaceId ? ` at ${name(f.workplaceId)}` : ''}.</p>
      ) : (
        <ul className="entries">
          {log.shifts.map((s) => {
            const tips = tipsText(s);
            return (
              <li key={s.id}>
                <button className="entry" onClick={() => onEdit(s.tipsPending ? { kind: 'tips', entry: s } : { kind: 'shift', entry: s })}>
                  <span className="entry-main">
                    <span>
                      {formatDate(s.date)}
                      {!f.workplaceId && <span className="muted"> · {name(s.workplaceId)}</span>}
                    </span>
                    <span className="shift-times">
                      {s.startedAt && s.endedAt ? (
                        <>
                          {localTime(s.startedAt)} – {localTime(s.endedAt)}
                        </>
                      ) : (
                        <span className="muted">no start/end time</span>
                      )}
                    </span>
                    <span className={`small ${s.tipsPending ? 'add-tips' : 'muted'}`}>
                      {formatMoney(shiftPay(s))}
                      {tips && ` · ${tips}`}
                      {s.note ? ` · ${s.note}` : ''}
                    </span>
                  </span>
                  <strong className="shift-hours">{s.hours} h</strong>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
