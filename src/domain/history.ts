import { advancesFor, expectedPayDate, payLeft, paysNextMonth, shiftPay } from './pay';
import type { ActualPay, Advance, IsoDate, IsoMonth, Ledger, Money, Shift } from './types';

/** Adds amounts of one currency; undefined when they are in different currencies (nothing to add is zero EUR). */
export function sumSame(list: Money[]): Money | undefined {
  if (list.length === 0) return { amountMinor: 0, currency: 'EUR' };
  const currency = list[0].currency;
  if (list.some((m) => m.currency !== currency)) return undefined;
  return { amountMinor: list.reduce((n, m) => n + m.amountMinor, 0), currency };
}

export interface WorkMonth {
  month: IsoMonth;
  shifts: Shift[];
  hours: number;
  cardTips?: Money;
  cashTips?: Money;
  /** Hours x rate. */
  estimatedPay?: Money;
  /** Avans paid for this month's work. */
  advances: Advance[];
  /** Hours x rate minus the avans; undefined with mixed currencies. */
  estimatedLeft?: Money;
  /** What came, when entered. */
  actual?: ActualPay;
  /** For restaurants that pay next month and the pay has not come yet. */
  expectedDate?: IsoDate;
}

/** Everything about one restaurant, grouped by the month the work was done, newest first. */
export function workplaceHistory(ledger: Ledger, workplaceId: string): WorkMonth[] {
  const w = ledger.workplaces.find((x) => x.id === workplaceId);
  const months = new Map<IsoMonth, Shift[]>();
  for (const s of ledger.shifts) {
    if (s.workplaceId !== workplaceId) continue;
    const m = s.date.slice(0, 7);
    months.set(m, [...(months.get(m) ?? []), s]);
  }
  const actual = new Map((ledger.actualPay ?? []).filter((a) => a.workplaceId === workplaceId).map((a) => [a.month, a]));
  for (const a of ledger.advances ?? []) if (a.workplaceId === workplaceId && !months.has(a.month)) months.set(a.month, []);
  for (const m of actual.keys()) if (!months.has(m)) months.set(m, []);
  return [...months.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([month, shifts]) => {
      shifts.sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? '').localeCompare(a.startedAt ?? ''));
      const a = actual.get(month);
      const advances = advancesFor(ledger, workplaceId, month);
      const estimatedPay = sumSame(shifts.map(shiftPay));
      return {
        month,
        shifts,
        hours: Math.round(shifts.reduce((n, s) => n + s.hours, 0) * 100) / 100,
        cardTips: sumSame(shifts.map((s) => s.cardTips).filter((t) => t.amountMinor !== 0)),
        cashTips: sumSame(shifts.map((s) => s.cashTips).filter((t) => t.amountMinor !== 0)),
        estimatedPay,
        advances,
        estimatedLeft: payLeft(estimatedPay, advances),
        actual: a,
        expectedDate: !a && paysNextMonth(w) && shifts.length > 0 ? expectedPayDate(w, month) : undefined,
      };
    });
}
