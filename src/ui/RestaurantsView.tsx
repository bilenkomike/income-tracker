import { DEFAULT_PAY_DAY, formatMoney, type Ledger } from '../domain';
import type { Editing } from './forms';

export function RestaurantsView({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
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
                <button className="entry" onClick={() => onEdit({ kind: 'workplace', entry: p })}>
                  <span className="entry-main">
                    <span>
                      {p.name}
                      {p.archived && <span className="muted small"> (archived)</span>}
                    </span>
                    <span className="muted small">
                      {count} shifts · {p.payDay === 0 ? 'pay counted in the same month' : `paid ~day ${p.payDay ?? DEFAULT_PAY_DAY} of next month`}
                    </span>
                  </span>
                  <span>{formatMoney(p.hourlyRate)}/h</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
