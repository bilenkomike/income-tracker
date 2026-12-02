import type { IsoDate, IsoMonth } from './types';

export function inMonth(date: IsoDate, month: IsoMonth): boolean {
  return date.startsWith(`${month}-`);
}

export function lastDayOfMonth(month: IsoMonth): IsoDate {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m, 0).getDate();
  return `${month}-${String(d).padStart(2, '0')}`;
}

export function shiftMonth(month: IsoMonth, delta: number): IsoMonth {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** The day before the month starts: a balance on this day (end of day) is the month's opening balance. */
export function openingDate(month: IsoMonth): IsoDate {
  return lastDayOfMonth(shiftMonth(month, -1));
}

/** Day `day` of `month`, clamped to the month's last day (31 in February becomes the 28th/29th). */
export function dayInMonth(month: IsoMonth, day: number): IsoDate {
  const last = Number(lastDayOfMonth(month).slice(8, 10));
  return `${month}-${String(Math.min(Math.max(1, Math.round(day)), last)).padStart(2, '0')}`;
}
