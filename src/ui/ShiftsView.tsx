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
import { Icon, MonthNav, PlaceAvatar } from './bits';
import type { Editing } from './forms';
import { toShiftFilter, type ShiftsFilter } from './shiftsFilter';
import { formatDate, monthName } from './hooks';

const fmt = (m?: Money) => (m ? formatMoney(m) : 'mixed currencies');

/** "+€25.00 tips"; card and cash apart when they are in different currencies. */
function tipsText(s: Shift) {
  const list = [s.cardTips, s.cashTips].filter((t) => t.amountMinor !== 0);
  if (list.length === 0) return '';
  const total = sumSame(list);
  return `+${total ? formatMoney(total) : list.map((t) => formatMoney(t)).join(' +')} tips`;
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
        <button className="round-btn primary" aria-label="Add a shift" onClick={() => onEdit({ kind: 'shift', workplaceId: f.workplaceId })}>
          <Icon name="plus" />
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
        <MonthNav label={monthName(f.month)} onStep={(n) => set({ month: shiftMonth(f.month, n) })} />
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

      <section className="summary-card">
        <div>
          <span className="small">Estimated pay</span>
          <strong>{fmt(log.pay)}</strong>
        </div>
        <div className="summary-side small">
          <span>
            {log.shifts.length} {log.shifts.length === 1 ? 'shift' : 'shifts'}, {log.hours} h
          </span>
          <span>Tips {fmt(tips)}</span>
          {tips && tips.amountMinor > 0 && (
            <span>
              card {fmt(log.cardTips)}, cash {fmt(log.cashTips)}
            </span>
          )}
        </div>
      </section>
      {log.timed < log.shifts.length && <p className="muted small shift-tips-line">{log.shifts.length - log.timed} without start and end times</p>}

      {log.shifts.length === 0 ? (
        <p className="empty muted">No shifts {f.period === 'all' ? 'yet' : 'in this period'}{f.workplaceId ? ` at ${name(f.workplaceId)}` : ''}.</p>
      ) : (
        <ul className="entries">
          {log.shifts.map((s) => {
            const tips = tipsText(s);
            return (
              <li key={s.id}>
                <button className="entry" onClick={() => onEdit(s.tipsPending ? { kind: 'tips', entry: s } : { kind: 'shift', entry: s })}>
                  <PlaceAvatar id={s.workplaceId} places={ledger.workplaces} />
                  <span className="entry-main">
                    <span className="entry-title">
                      {formatDate(s.date)}
                      {!f.workplaceId && <span className="visually-hidden">, {name(s.workplaceId)}</span>}
                    </span>
                    <span className="muted small">
                      {s.startedAt && s.endedAt ? `${localTime(s.startedAt)}–${localTime(s.endedAt)}` : 'No times'}, {s.hours} h
                    </span>
                    {s.note && <span className="muted small">{s.note}</span>}
                  </span>
                  <span className="entry-end">
                    <span className="entry-amount">{formatMoney(shiftPay(s))}</span>
                    {s.tipsPending ? <span className="small link">Add tips</span> : tips && <span className="small pos">{tips}</span>}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
