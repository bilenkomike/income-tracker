import { todayIso } from './rates';
import type { RunningShift, Shift, Workplace } from './types';

/** Worked hours between two instants, rounded to the nearest minute and returned in hours (2 decimals). */
export function hoursWorked(startedAt: string, endedAt: string): number {
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  if (!(ms > 0)) return 0;
  const minutes = Math.round(ms / 60000);
  return Math.round((minutes / 60) * 100) / 100;
}

/** "3:07" style elapsed time, hours and minutes. */
export function formatElapsed(startedAt: string, now: Date = new Date()): string {
  const ms = Math.max(0, now.getTime() - new Date(startedAt).getTime());
  const totalMin = Math.floor(ms / 60000);
  return `${Math.floor(totalMin / 60)}:${String(totalMin % 60).padStart(2, '0')}`;
}

/**
 * Turn a running shift into a saved shift when the End button is pressed.
 * The shift is dated on the day it started (a shift past midnight belongs to the evening it began),
 * takes the restaurant's current rate, and is marked as waiting for tips.
 */
export function finishShift(running: RunningShift, workplace: Workplace, endedAt: string, id: string): Shift {
  const hourlyRate = workplace.hourlyRate;
  return {
    id,
    workplaceId: running.workplaceId,
    date: todayIso(new Date(running.startedAt)),
    hours: hoursWorked(running.startedAt, endedAt),
    hourlyRate,
    cardTips: { amountMinor: 0, currency: hourlyRate.currency },
    cashTips: { amountMinor: 0, currency: hourlyRate.currency },
    startedAt: running.startedAt,
    endedAt,
    tipsPending: true,
  };
}

/** Shifts still waiting for tips, oldest first. */
export function shiftsAwaitingTips(shifts: Shift[]): Shift[] {
  return shifts.filter((s) => s.tipsPending).sort((a, b) => a.date.localeCompare(b.date));
}

/** Local "HH:MM" of an ISO date-time, for time inputs. */
export function localTime(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * Move a start time to a new "HH:MM" (when you forgot to tap Start).
 * Picks the most recent such moment that is not in the future, so 23:30 typed at 01:00 means yesterday.
 */
export function withStartTime(hhmm: string, now: Date = new Date()): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h, m, 0, 0);
  if (d.getTime() > now.getTime()) d.setDate(d.getDate() - 1);
  return d.toISOString();
}
