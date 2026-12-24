import { useState } from 'react';
import {
  advancesFor,
  DEFAULT_PAY_DAY,
  expectedPayDate,
  formatMoney,
  lastDayOfMonth,
  localTime,
  shiftLog,
  shiftPay,
  sumSame,
  todayIso,
  workplaceHistory,
  type Ledger,
  type Money,
  type Workplace,
} from '../domain';
import { Icon, PlaceAvatar } from './bits';
import type { Editing } from './forms';
import { formatDate, formatDay, monthName } from './hooks';
import { placeColor } from './look';

const fmt = (m?: Money) => (m ? formatMoney(m) : 'mixed currencies');
export function RestaurantsView({
  ledger,
  onEdit,
  onShowShifts,
}: {
  ledger: Ledger;
  onEdit: (e: Editing) => void;
  onShowShifts: (workplaceId: string, month: string) => void;
}) {
  const [pickedId, setPickedId] = useState<string>();
  const lastShift = [...ledger.shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const byName = [...ledger.workplaces].sort((a, b) => a.name.localeCompare(b.name));
  const active = byName.filter((p) => !p.archived);
  const archived = byName.filter((p) => p.archived);
  const picked = byName.find((p) => p.id === pickedId) ?? active.find((p) => p.id === lastShift?.workplaceId) ?? active[0] ?? archived[0];
  // The open card lies on top of the stack; the others show their name and rate behind it.
  const stack = [...active.filter((p) => p.id !== picked?.id), ...(picked ? [picked] : [])];

  return (
    <div className="view">
      <header className="view-head">
        <h1>Places</h1>
        <button className="round-btn primary" aria-label="Add a restaurant" onClick={() => onEdit({ kind: 'workplace' })}>
          <Icon name="plus" />
        </button>
      </header>
      {!picked ? (
        <p className="empty muted">Tap + to add each place you work at with its hourly rate. Shifts use it as the default.</p>
      ) : (
        <>
          <div className="place-stack">
            {stack.map((p) => (
              <PlaceCard key={p.id} ledger={ledger} workplace={p} open={p.id === picked.id} onOpen={() => setPickedId(p.id)} />
            ))}
          </div>
          <RestaurantDetail key={picked.id} ledger={ledger} workplace={picked} onEdit={onEdit} onShowShifts={onShowShifts} />
        </>
      )}
      {archived.some((p) => p.id !== picked?.id) && (
        <section className="day-group">
          <h3>No longer working here</h3>
          <ul className="entries">
            {archived
              .filter((p) => p.id !== picked?.id)
              .map((p) => (
                <li key={p.id}>
                  <button className="entry" onClick={() => (setPickedId(p.id), window.scrollTo(0, 0))}>
                    <PlaceAvatar id={p.id} places={ledger.workplaces} />
                    <span className="entry-main">
                      <span className="entry-title">{p.name}</span>
                      <span className="muted small">{formatMoney(p.hourlyRate)}/h</span>
                    </span>
                    <Icon name="right" size={20} />
                  </button>
                </li>
              ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** A restaurant as a bank card: name, rate and this month's estimated pay. */
function PlaceCard({ ledger, workplace: w, open, onOpen }: { ledger: Ledger; workplace: Workplace; open: boolean; onOpen: () => void }) {
  const month = todayIso().slice(0, 7);
  const log = shiftLog(ledger, { workplaceId: w.id, from: `${month}-01`, to: lastDayOfMonth(month) });
  const payDate = expectedPayDate(w, month);
  const advances = advancesFor(ledger, w.id, month);
  return (
    <button className="place-card" style={{ background: placeColor(w.id, ledger.workplaces) }} aria-pressed={open} onClick={onOpen}>
      <span className="place-card-top">
        <strong>{w.name}</strong>
        <span>{formatMoney(w.hourlyRate)}/h</span>
      </span>
      {open && (
        <span className="place-card-bottom">
          <span>
            <span className="small">{monthName(month, false)} so far</span>
            <strong>{log.shifts.length === 0 ? formatMoney({ ...w.hourlyRate, amountMinor: 0 }) : fmt(log.pay)}</strong>
          </span>
          <span className="small place-card-side">
            <span>{log.hours} h</span>
            {advances.length > 0 && <span>Avans {fmt(sumSame(advances.map((a) => a.amount)))}</span>}
            <span>{payDate ? `Pay ~${formatDay(payDate)}` : 'Paid the same month'}</span>
          </span>
        </span>
      )}
    </button>
  );
}

/** Under the open card: its all-time totals and every shift and payment, by the month the work was done. */
function RestaurantDetail({
  ledger,
  workplace: w,
  onEdit,
  onShowShifts,
}: {
  ledger: Ledger;
  workplace: Workplace;
  onEdit: (e: Editing) => void;
  onShowShifts: (workplaceId: string, month: string) => void;
}) {
  const history = workplaceHistory(ledger, w.id);
  const shifts = history.flatMap((m) => m.shifts);
  const hours = Math.round(shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100;
  const tips = sumSame(shifts.flatMap((s) => [s.cardTips, s.cashTips]).filter((t) => t.amountMinor !== 0));
  const came = sumSame(history.flatMap((m) => [...m.advances, ...(m.actual ? [m.actual] : [])].map((x) => x.amount)));

  return (
    <>
      <div className="day-head">
        <h2 className="section-head">{w.name}</h2>
        <button className="link-btn" onClick={() => onEdit({ kind: 'workplace', entry: w })}>
          Edit
        </button>
      </div>

      <section className="card">
        <div className="totals">
          <div>
            <span className="muted small">Shifts</span>
            <strong>{shifts.length}</strong>
          </div>
          <div>
            <span className="muted small">Tips</span>
            <strong>{fmt(tips)}</strong>
          </div>
          <div>
            <span className="muted small">Pay came</span>
            <strong>{fmt(came)}</strong>
          </div>
        </div>
        <p className="muted small totals-note">
          All time, {hours} h. {w.payDay === 0 ? 'Pay counted in the same month' : `Paid ~day ${w.payDay ?? DEFAULT_PAY_DAY} of next month`}
          {w.archived ? '. No longer working here' : ''}
        </p>
      </section>

      {!w.archived && (
        <div className="place-actions">
          <button className="btn soft" onClick={() => onEdit({ kind: 'shift', workplaceId: w.id })}>
            <Icon name="plus" size={20} /> Shift
          </button>
          <button className="btn soft" onClick={() => onEdit({ kind: 'advance', workplaceId: w.id })}>
            <Icon name="plus" size={20} /> Avans
          </button>
        </div>
      )}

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
              {m.advances.map((a) => (
                <li key={a.id}>
                  <button className="entry" onClick={() => onEdit({ kind: 'advance', entry: a })}>
                    <span className="entry-main">
                      <span className="entry-title">Avans</span>
                      <span className="muted small">
                        Came {formatDate(a.date)}
                        {a.alreadyCounted && ', not added to income'}
                      </span>
                      {a.note && <span className="muted small">{a.note}</span>}
                    </span>
                    <span className={`entry-amount${a.alreadyCounted ? ' muted' : ' pos'}`}>{formatMoney(a.amount)}</span>
                  </button>
                </li>
              ))}
              <li>
                <button
                  className="entry"
                  onClick={() => onEdit({ kind: 'actualPay', workplaceId: w.id, month: m.month, estimate: m.estimatedPay, entry: m.actual })}
                >
                  <span className="entry-main">
                    <span className="entry-title">{m.advances.length > 0 ? 'Rest of the pay' : 'Hourly pay'}</span>
                    <span className="muted small">
                      {m.actual ? `Came ${formatDate(m.actual.date)}, est. ${fmt(m.estimatedPay)}` : m.expectedDate ? `Expected ~${formatDate(m.expectedDate)}` : 'Estimate'}
                    </span>
                    {!m.actual && m.advances.length > 0 && <span className="muted small">Est. {fmt(m.estimatedPay)} minus avans</span>}
                    {m.actual && m.advances.length === 0 && m.estimatedPay && m.estimatedPay.amountMinor > 0 && m.actual.amount.currency === m.estimatedPay.currency && (
                      <span className="muted small">{signed(m.actual.amount.amountMinor - m.estimatedPay.amountMinor, m.actual.amount.currency)} vs estimate</span>
                    )}
                  </span>
                  <span className={`entry-amount${m.actual ? ' pos' : ''}`}>{m.actual ? formatMoney(m.actual.amount) : fmt(m.estimatedLeft)}</span>
                  {!m.actual && <span className="pill solid">Came</span>}
                </button>
              </li>
              {(!monthTips || monthTips.amountMinor !== 0) && (
                <li className="entry static">
                  <span className="entry-main">
                    <span className="entry-title">Tips</span>
                    <span className="muted small">
                      Card {fmt(m.cardTips)}, cash {fmt(m.cashTips)}
                    </span>
                  </span>
                  <span className="entry-amount pos">{fmt(monthTips)}</span>
                </li>
              )}
              {m.shifts.map((s) => {
                const t = [s.cardTips.amountMinor && `card ${formatMoney(s.cardTips)}`, s.cashTips.amountMinor && `cash ${formatMoney(s.cashTips)}`]
                  .filter(Boolean)
                  .join(' + ');
                const times = s.startedAt && s.endedAt ? `${localTime(s.startedAt)}–${localTime(s.endedAt)}, ` : '';
                return (
                  <li key={s.id}>
                    <button className="entry" onClick={() => onEdit(s.tipsPending ? { kind: 'tips', entry: s } : { kind: 'shift', entry: s })}>
                      <span className="entry-main">
                        <span className="entry-title">{formatDate(s.date)}</span>
                        <span className="muted small">
                          {times}
                          {s.hours} h × {formatMoney(s.hourlyRate)}
                          {t && ` · tips ${t}`}
                        </span>
                        {s.note && <span className="muted small">{s.note}</span>}
                      </span>
                      <span className="entry-end">
                        <span className="entry-amount">{formatMoney(shiftPay(s))}</span>
                        {s.tipsPending && <span className="small link">Add tips</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function signed(minor: number, currency: string) {
  if (minor === 0) return '±0';
  return `${minor > 0 ? '+' : '−'}${formatMoney({ amountMinor: Math.abs(minor), currency })}`;
}
