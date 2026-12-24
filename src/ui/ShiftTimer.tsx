import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import {
  finishShift,
  formatElapsed,
  formatMoney,
  hoursWorked,
  localTime,
  shiftPay,
  withStartTime,
  type Ledger,
  type RunningShift,
  type Shift,
} from '../domain';
import { db, newId } from '../data/db';
import type { Editing } from './forms';
import { Icon, PlaceAvatar } from './bits';
import { Sheet } from './Sheet';

const KEY = 'runningShift';

/** The shift currently on the clock, kept in IndexedDB so it survives closing the app. */
function useRunningShift(): RunningShift | null | undefined {
  return useLiveQuery(async () => ((await db.settings.get(KEY))?.value as RunningShift | undefined) ?? null, []);
}

function useNow(intervalMs: number, active: boolean) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active) return;
    const tick = () => setNow(new Date());
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [intervalMs, active]);
  return now;
}

/**
 * The buttons in the Home header: start a shift, add income or an expense, open the report.
 * While a shift is running, the clock takes the place of the round buttons.
 */
export function ShiftTimer({ ledger, onEdit, onReport }: { ledger: Ledger; onEdit: (e: Editing) => void; onReport: () => void }) {
  const running = useRunningShift();
  const now = useNow(15000, !!running);
  const [picking, setPicking] = useState(false);
  const lastShift = [...ledger.shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const places = ledger.workplaces
    .filter((w) => !w.archived)
    .sort((a, b) => Number(b.id === lastShift?.workplaceId) - Number(a.id === lastShift?.workplaceId) || a.name.localeCompare(b.name));

  // Not read from the database yet: keep the space, so the screen does not jump.
  if (running === undefined) return <div className="quick-actions" />;

  if (!running) {
    const start = async (workplaceId: string) => {
      const value: RunningShift = { workplaceId, startedAt: new Date().toISOString() };
      setPicking(false);
      await db.settings.put({ key: KEY, value });
    };
    const onStart = () => {
      if (places.length === 0) onEdit({ kind: 'workplace' });
      else if (places.length === 1) start(places[0].id);
      else setPicking(true);
    };
    return (
      <>
        <div className="quick-actions">
          <button className="quick main" onClick={onStart}>
            <span>
              <Icon name="play" size={24} />
            </span>
            Start shift
          </button>
          <button className="quick" onClick={() => onEdit({ kind: 'income' })}>
            <span>
              <Icon name="down" size={24} />
            </span>
            Income
          </button>
          <button className="quick" onClick={() => onEdit({ kind: 'expense' })}>
            <span>
              <Icon name="up" size={24} />
            </span>
            Expense
          </button>
          <button className="quick" onClick={onReport}>
            <span>
              <Icon name="doc" size={24} />
            </span>
            Report
          </button>
        </div>
        {picking && (
          <Sheet title="Where are you working?" onClose={() => setPicking(false)}>
            <ul className="entries pick-list">
              {places.map((p) => (
                <li key={p.id}>
                  <button className="entry" onClick={() => start(p.id)}>
                    <PlaceAvatar id={p.id} places={ledger.workplaces} />
                    <span className="entry-main">
                      <span className="entry-title">{p.name}</span>
                      <span className="muted small">{formatMoney(p.hourlyRate)}/h</span>
                    </span>
                    <span className="pill">Start</span>
                  </button>
                </li>
              ))}
            </ul>
          </Sheet>
        )}
      </>
    );
  }

  const place = ledger.workplaces.find((w) => w.id === running.workplaceId);
  const earned = place
    ? formatMoney(shiftPay({ hours: hoursWorked(running.startedAt, now.toISOString()), hourlyRate: place.hourlyRate } as Shift))
    : undefined;

  const end = async () => {
    const endedAt = new Date().toISOString();
    if (!place) return;
    const shift = finishShift(running, place, endedAt, newId());
    await db.transaction('rw', [db.shifts, db.settings], async () => {
      if (shift.hours > 0) await db.shifts.put(shift);
      await db.settings.delete(KEY);
    });
    if (shift.hours > 0) onEdit({ kind: 'tips', entry: shift });
  };

  const cancel = async () => {
    if (window.confirm('Discard this shift? Nothing will be saved.')) await db.settings.delete(KEY);
  };

  const changeStart = async (hhmm: string) => {
    if (!hhmm) return;
    await db.settings.put({ key: KEY, value: { ...running, startedAt: withStartTime(hhmm) } });
  };

  return (
    <>
      <section className="timer-card" aria-label="Running shift">
        <div className="timer-top">
          <span className="timer-place">
            <span className="pulse" aria-hidden />
            On shift at {place?.name ?? 'restaurant'}
          </span>
          <label className="timer-start">
            Started{' '}
            <input type="time" aria-label="Start time" value={localTime(running.startedAt)} onChange={(e) => changeStart(e.target.value)} />
          </label>
        </div>
        <div className="timer-now">
          <strong>{formatElapsed(running.startedAt, now).replace(/^(\d+):0?(\d+)$/, '$1 h $2 m')}</strong>
          {earned && <span>{earned} so far</span>}
        </div>
        <div className="timer-actions">
          <button className="btn" onClick={cancel}>
            Discard
          </button>
          <button className="btn end-btn" onClick={end}>
            <Icon name="stop" size={20} /> End shift
          </button>
        </div>
      </section>
      <div className="quick-pills">
        <button onClick={() => onEdit({ kind: 'income' })}>
          <Icon name="down" size={18} /> Income
        </button>
        <button onClick={() => onEdit({ kind: 'expense' })}>
          <Icon name="up" size={18} /> Expense
        </button>
        <button onClick={onReport}>
          <Icon name="doc" size={18} /> Report
        </button>
      </div>
    </>
  );
}
