import type { ReactNode } from 'react';
import { formatMoney, type CurrentBalance, type Money, type MonthlySummary, type Workplace } from '../domain';
import { ICONS, type IconName } from './icons';
import { categoryIcon, placeColor } from './look';

const fmt = (m?: Money) => (m ? formatMoney(m) : '…');

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      className={`icon icon-${name}`}
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={name === 'play' || name === 'stop' ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {ICONS[name]}
    </svg>
  );
}

/** The restaurant's initial on its own color, the same color everywhere in the app. */
export function PlaceAvatar({ id, places }: { id: string; places: Workplace[] }) {
  const name = places.find((p) => p.id === id)?.name ?? '?';
  return (
    <span className="avatar place" style={{ background: placeColor(id, places) }} aria-hidden="true">
      {[...name.trim()][0]?.toUpperCase() ?? '?'}
    </span>
  );
}

export function CategoryAvatar({ name, kind }: { name: string; kind: 'income' | 'expense' }) {
  return (
    <span className="avatar">
      <Icon name={categoryIcon(name, kind)} />
    </span>
  );
}

export function IconAvatar({ name }: { name: IconName }) {
  return (
    <span className="avatar">
      <Icon name={name} />
    </span>
  );
}

/** ‹ December 2026 › */
export function MonthNav({ label, onStep, as: Tag = 'h2' }: { label: ReactNode; onStep: (delta: number) => void; as?: 'h1' | 'h2' }) {
  return (
    <div className="month-head">
      <button className="icon-btn" aria-label="Previous month" onClick={() => onStep(-1)}>
        <Icon name="left" />
      </button>
      <Tag>{label}</Tag>
      <button className="icon-btn" aria-label="Next month" onClick={() => onStep(1)}>
        <Icon name="right" />
      </button>
    </div>
  );
}

/** Income, expenses and net of a month side by side. */
export function TotalsCard({ summary: s }: { summary?: MonthlySummary }) {
  return (
    <section className="card">
      <div className="totals">
        <div>
          <span className="muted small">Income</span>
          <strong className="pos">{fmt(s?.totalIncome)}</strong>
        </div>
        <div>
          <span className="muted small">Expenses</span>
          <strong>{fmt(s?.expenses)}</strong>
        </div>
        <div>
          <span className="muted small">Net</span>
          <strong className={s && s.net.amountMinor < 0 ? 'neg' : undefined}>{s ? signed(s.net) : '…'}</strong>
        </div>
      </div>
      {s && s.expectedPay.amountMinor > 0 && <p className="muted small totals-note">Income includes {fmt(s.expectedPay)} still expected</p>}
    </section>
  );
}

/** The rows from the starting balance to the balance now. */
export function BalanceLines({ balance: b, startLabel, endLabel }: { balance: CurrentBalance; startLabel: ReactNode; endLabel: string }) {
  return (
    <dl className="lines ladder">
      <dt>{startLabel}</dt>
      <dd>{fmt(b.starting)}</dd>
      <dt>Hourly pay that came</dt>
      <dd className={b.payReceivedSince.amountMinor > 0 ? 'pos' : undefined}>{signed(b.payReceivedSince)}</dd>
      {b.advancesSince.amountMinor > 0 && (
        <>
          <dt>Avans</dt>
          <dd className="pos">{signed(b.advancesSince)}</dd>
        </>
      )}
      <dt>Tips</dt>
      <dd className={b.tipsSince.amountMinor > 0 ? 'pos' : undefined}>{signed(b.tipsSince)}</dd>
      <dt>Other income</dt>
      <dd className={b.otherIncomeSince.amountMinor > 0 ? 'pos' : undefined}>{signed(b.otherIncomeSince)}</dd>
      <dt>Expenses</dt>
      <dd>{signed({ ...b.expensesSince, amountMinor: -b.expensesSince.amountMinor })}</dd>
      <dt className="total">{endLabel}</dt>
      <dd className="total">{fmt(b.balance)}</dd>
    </dl>
  );
}

function signed(m: Money) {
  return `${m.amountMinor < 0 ? '−' : m.amountMinor > 0 ? '+' : ''}${formatMoney({ ...m, amountMinor: Math.abs(m.amountMinor) })}`;
}
