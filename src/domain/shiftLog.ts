import { sumSame } from './history';
import { shiftPay } from './pay';
import type { IsoDate, Ledger, Money, Shift } from './types';

/** Which shifts to show on the Shifts screen. Every field is optional; nothing set means all shifts. */
export interface ShiftFilter {
  /** Only this restaurant. */
  workplaceId?: string;
  /** First day to include (YYYY-MM-DD). */
  from?: IsoDate;
  /** Last day to include (YYYY-MM-DD). */
  to?: IsoDate;
  /** Only shifts still waiting for tips. */
  tipsPending?: boolean;
}

export interface ShiftLog {
  /** Newest first; on the same day, the later start first. */
  shifts: Shift[];
  hours: number;
  /** Hours x rate; undefined when the shifts use different currencies. */
  pay?: Money;
  cardTips?: Money;
  cashTips?: Money;
  /** How many of the shifts have a start and end time. */
  timed: number;
}

/** The shifts that match the filter, with their totals. */
export function shiftLog(ledger: Ledger, filter: ShiftFilter = {}): ShiftLog {
  const shifts = ledger.shifts
    .filter(
      (s) =>
        (!filter.workplaceId || s.workplaceId === filter.workplaceId) &&
        (!filter.from || s.date >= filter.from) &&
        (!filter.to || s.date <= filter.to) &&
        (!filter.tipsPending || !!s.tipsPending),
    )
    .sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
  return {
    shifts,
    hours: Math.round(shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100,
    pay: sumSame(shifts.map(shiftPay)),
    cardTips: sumSame(shifts.map((s) => s.cardTips).filter((t) => t.amountMinor !== 0)),
    cashTips: sumSame(shifts.map((s) => s.cashTips).filter((t) => t.amountMinor !== 0)),
    timed: shifts.filter((s) => s.startedAt && s.endedAt).length,
  };
}

/**
 * Start and end of a shift typed as "HH:MM" on its date, as ISO date-times (local time).
 * An end at or before the start is the next day (a shift past midnight). Undefined unless both are given.
 */
export function shiftTimesOn(date: IsoDate, start: string, end: string): { startedAt: string; endedAt: string } | undefined {
  if (!date || !/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end)) return undefined;
  const [y, m, d] = date.split('-').map(Number);
  const [sh, sm] = start.split(':').map(Number);
  const [eh, em] = end.split(':').map(Number);
  const s = new Date(y, m - 1, d, sh, sm);
  const e = new Date(y, m - 1, d, eh, em);
  if (e <= s) e.setDate(e.getDate() + 1);
  return { startedAt: s.toISOString(), endedAt: e.toISOString() };
}
