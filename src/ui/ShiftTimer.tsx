import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useState } from 'react';
import {
  finishShift,
  formatElapsed,
  formatMoney,
  hoursWorked,
  localTime,
  shiftPay,
  shiftsAwaitingTips,
  withStartTime,
  type Ledger,
  type RunningShift,
  type Shift,
} from '../domain';
import { db, newId } from '../data/db';
import type { Editing } from './forms';
import { formatDate } from './hooks';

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

export function ShiftTimer({
  ledger,
  onEdit,
  onlyWhenRunning = false,
}: {
  ledger: Ledger;
  onEdit: (e: Editing) => void;
  /** On past or future months, show the card only while a shift is running. */
  onlyWhenRunning?: boolean;
}) {
  const running = useRunningShift();
  const now = useNow(15000, !!running);
  const places = ledger.workplaces.filter((w) => !w.archived);
  const lastShift = [...ledger.shifts].sort((a, b) => b.date.localeCompare(a.date))[0];
  const [picked, setPicked] = useState<string>();
  const workplaceId = picked ?? places.find((p) => p.id === lastShift?.workplaceId)?.id ?? places[0]?.id;

  if (running === undefined || (!running && onlyWhenRunning)) return null;

  if (!running) {
    if (places.length === 0) {
      return (
        <section className="card timer-card">
          <h3>Shift</h3>
          <p className="muted small">Add the restaurant you work at to start shifts with one tap.</p>
          <button className="btn primary" onClick={() => onEdit({ kind: 'workplace' })}>
            Add restaurant
          </button>
        </section>
      );
    }
    const start = async () => {
      if (!workplaceId) return;
      const value: RunningShift = { workplaceId, startedAt: new Date().toISOString() };
      await db.settings.put({ key: KEY, value });
    };
    return (
      <section className="card timer-card">
        <h3>Start a shift</h3>
        {places.length > 1 && (
          <div className="chips" role="radiogroup" aria-label="Restaurant">
            {places.map((p) => (
              <button
                key={p.id}
                role="radio"
                aria-checked={p.id === workplaceId}
                className={p.id === workplaceId ? 'chip active' : 'chip'}
                onClick={() => setPicked(p.id)}
              >
                {p.name}
              </button>
            ))}
          </div>
        )}
        <button className="btn primary start-btn" onClick={start}>
          ▶ Start shift{places.length === 1 ? ` at ${places[0].name}` : ''}
        </button>
      </section>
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
    <section className="card timer-card running" aria-live="polite">
      <div className="timer-top">
        <span className="pulse" aria-hidden />
        <span>
          On shift at <strong>{place?.name ?? 'restaurant'}</strong>
        </span>
      </div>
      <strong className="big timer-elapsed">{formatElapsed(running.startedAt, now)}</strong>
      <div className="timer-meta muted small">
        <label>
          Started{' '}
          <input
            type="time"
            className="inline-time"
            aria-label="Start time"
            value={localTime(running.startedAt)}
            onChange={(e) => changeStart(e.target.value)}
          />
        </label>
        {earned && <span>· {earned} so far</span>}
      </div>
      <div className="timer-actions">
        <button className="btn" onClick={cancel}>
          Discard
        </button>
        <button className="btn primary end-btn" onClick={end}>
          ■ End shift
        </button>
      </div>
    </section>
  );
}

/** Finished shifts with no tips entered yet, so they are easy to find and fill in later. */
export function TipsPending({ ledger, onEdit }: { ledger: Ledger; onEdit: (e: Editing) => void }) {
  const pending = shiftsAwaitingTips(ledger.shifts);
  if (pending.length === 0) return null;
  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  return (
    <section>
      <h3 className="section-title">
        Tips to add <span className="badge">{pending.length}</span>
      </h3>
      <ul className="entries">
        {pending.map((s) => (
          <li key={s.id}>
            <button className="entry" onClick={() => onEdit({ kind: 'tips', entry: s })}>
              <span className="entry-main">
                <span>{names.get(s.workplaceId) ?? 'Shift'}</span>
                <span className="muted small">
                  {formatDate(s.date)}
                  {s.startedAt && s.endedAt ? ` · ${localTime(s.startedAt)}–${localTime(s.endedAt)}` : ''} · {s.hours} h
                </span>
              </span>
              <span className="add-tips">Add tips ›</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
