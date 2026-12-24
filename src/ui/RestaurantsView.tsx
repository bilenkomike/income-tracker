import { useState } from 'react';
import {
  DEFAULT_PAY_DAY,
  formatMoney,
  localTime,
  shiftPay,
  sumSame,
  workplaceHistory,
  type Ledger,
  type Money,
  type Workplace,
} from '../domain';
import type { Editing } from './forms';
import { formatDate, monthName } from './hooks';

const fmt = (m?: Money) => (m ? formatMoney(m) : 'mixed currencies');
const payText = (p: Workplace) =>
  p.payDay === 0 ? 'pay counted in the same month' : `paid ~day ${p.payDay ?? DEFAULT_PAY_DAY} of next month`;

export function RestaurantsView({
  ledger,
  onEdit,
  onShowShifts,
}: {
  ledger: Ledger;
  onEdit: (e: Editing) => void;
  onShowShifts: (workplaceId: string, month: string) => void;
}) {
  const [openId, setOpenId] = useState<string>();
  const open = ledger.workplaces.find((w) => w.id === openId);
  if (open) return <RestaurantDetail ledger={ledger} workplace={open} onEdit={onEdit} onShowShifts={onShowShifts} onBack={() => setOpenId(undefined)} />;

  const places = [...ledger.workplaces].sort((a, b) => Number(!!a.archived) - Number(!!b.archived) || a.name.localeCompare(b.name));
  return (
    <div className="view">
      <header className="view-head">
        <h1>Restaurants</h1>
        <button className="btn primary" onClick={() => onEdit({ kind: 'workplace' })}>
          Add
        </button>
      </header>
      {places.length === 0 ? (
        <p className="empty muted">Add each place you work at with its hourly rate. Shifts use it as the default.</p>
      ) : (
        <ul className="entries">
          {places.map((p) => {
            const count = ledger.shifts.filter((s) => s.workplaceId === p.id).length;
            return (
              <li key={p.id}>
                <button className="entry" onClick={() => setOpenId(p.id)}>
                  <span className="entry-main">
                    <span>
                      {p.name}
                      {p.archived && <span className="muted small"> (archived)</span>}
                    </span>
                    <span className="muted small">
                      {count} {count === 1 ? 'shift' : 'shifts'} · {payText(p)}
                    </span>
                  </span>
                  <span>{formatMoney(p.hourlyRate)}/h ›</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/** One restaurant: its settings, all-time totals and every shift and payment, by the month the work was done. */
function RestaurantDetail({
  ledger,
  workplace: w,
  onEdit,
  onShowShifts,
  onBack,
}: {
  ledger: Ledger;
  workplace: Workplace;
  onEdit: (e: Editing) => void;
  onShowShifts: (workplaceId: string, month: string) => void;
  onBack: () => void;
}) {
  const history = workplaceHistory(ledger, w.id);
  const shifts = history.flatMap((m) => m.shifts);
  const hours = Math.round(shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100;
  const tips = sumSame(shifts.flatMap((s) => [s.cardTips, s.cashTips]).filter((t) => t.amountMinor !== 0));
  const came = sumSame(history.flatMap((m) => (m.actual ? [m.actual.amount] : [])));

  return (
    <div className="view">
      <header className="view-head">
        <button className="icon-btn" aria-label="Back to restaurants" onClick={onBack}>
          ‹
        </button>
        <h1 className="grow">{w.name}</h1>
        <button className="btn" onClick={() => onEdit({ kind: 'workplace', entry: w })}>
          Edit
        </button>
      </header>

      <section className="card">
        <dl className="lines">
          <dt>Hourly rate</dt>
          <dd>{formatMoney(w.hourlyRate)}/h</dd>
          <dt>Hourly pay</dt>
          <dd>{payText(w)}</dd>
          {w.archived && (
            <>
              <dt>Status</dt>
              <dd>no longer working here</dd>
            </>
          )}
        </dl>
      </section>

      <section className="totals">
        <div className="card">
          <span className="muted">Shifts</span>
          <strong>{shifts.length}</strong>
          <span className="muted small">{hours} h</span>
        </div>
        <div className="card">
          <span className="muted">Tips</span>
          <strong className="pos">{fmt(tips)}</strong>
        </div>
        <div className="card">
          <span className="muted">Pay came</span>
          <strong className="pos">{fmt(came)}</strong>
        </div>
      </section>

      <button className="btn primary" onClick={() => onEdit({ kind: 'shift', workplaceId: w.id })}>
        Add a shift
      </button>

      {history.length === 0 && <p className="empty muted">No shifts here yet.</p>}

      {history.map((m) => {
        const monthTips = sumSame([m.cardTips, m.cashTips].filter((t): t is Money => !!t && t.amountMinor !== 0));
        return (
          <section key={m.month} className="history-month">
            <h3 className="section-title month-title">
              <span>
                {monthName(m.month)}
                <span className="muted small">
                  {' '}
                  · {m.shifts.length} {m.shifts.length === 1 ? 'shift' : 'shifts'} · {m.hours} h
                </span>
              </span>
              {m.shifts.length > 0 && (
                <button className="link-btn small" onClick={() => onShowShifts(w.id, m.month)}>
                  Shifts ›
                </button>
              )}
            </h3>
            <ul className="entries">
              <li>
                <button
                  className="entry"
                  onClick={() => onEdit({ kind: 'actualPay', workplaceId: w.id, month: m.month, estimate: m.estimatedPay, entry: m.actual })}
                >
                  <span className="entry-main">
                    <span>
                      Hourly pay{' '}
                      {m.actual ? (
                        <span className="tag ok">came {formatDate(m.actual.date)}</span>
                      ) : m.expectedDate ? (
                        <span className="tag">expected ~{formatDate(m.expectedDate)}</span>
                      ) : (
                        <span className="tag">estimate</span>
                      )}
                    </span>
                    <span className="muted small">
                      est. {fmt(m.estimatedPay)}
                      {m.actual && m.estimatedPay && m.actual.amount.currency === m.estimatedPay.currency && (
                        <> · difference {signed(m.actual.amount.amountMinor - m.estimatedPay.amountMinor, m.actual.amount.currency)}</>
                      )}
                      {!m.actual && ' · tap when it came'}
                    </span>
                  </span>
                  <span className={m.actual ? 'pos' : 'muted'}>{m.actual ? formatMoney(m.actual.amount) : fmt(m.estimatedPay)}</span>
                </button>
              </li>
              {monthTips && monthTips.amountMinor !== 0 && (
                <li className="entry static">
                  <span className="entry-main">
                    <span>Tips</span>
                    <span className="muted small">
                      card {fmt(m.cardTips)} · cash {fmt(m.cashTips)}
                    </span>
                  </span>
                  <span className="pos">{formatMoney(monthTips)}</span>
                </li>
              )}
              {m.shifts.map((s) => {
                const t = [s.cardTips.amountMinor && `card ${formatMoney(s.cardTips)}`, s.cashTips.amountMinor && `cash ${formatMoney(s.cashTips)}`]
                  .filter(Boolean)
                  .join(' · ');
                const times = s.startedAt && s.endedAt ? `${localTime(s.startedAt)}–${localTime(s.endedAt)} · ` : '';
                return (
                  <li key={s.id}>
                    <button className="entry" onClick={() => onEdit(s.tipsPending ? { kind: 'tips', entry: s } : { kind: 'shift', entry: s })}>
                      <span className="entry-main">
                        <span>{formatDate(s.date)}</span>
                        <span className="muted small">
                          {times}
                          {s.hours} h × {formatMoney(s.hourlyRate)} = {formatMoney(shiftPay(s))}
                          {t ? ` · tips ${t}` : s.tipsPending ? ' · tips to add' : ''}
                          {s.note ? ` · ${s.note}` : ''}
                        </span>
                      </span>
                      <span className="muted">{formatMoney(shiftPay(s))}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function signed(minor: number, currency: string) {
  if (minor === 0) return '±0';
  return `${minor > 0 ? '+' : '−'}${formatMoney({ amountMinor: Math.abs(minor), currency })}`;
}
