import { dayInMonth, shiftMonth } from './dates';
import type { ActualPay, Advance, IsoDate, IsoMonth, Ledger, Money, Shift, Workplace } from './types';

/** Pay for one shift in the shift's own currency: hours x hourly rate, rounded to the cent. */
export function shiftPay(shift: Shift): Money {
  return {
    amountMinor: Math.round(shift.hours * shift.hourlyRate.amountMinor),
    currency: shift.hourlyRate.currency,
  };
}

/** Pay day used when a restaurant has none set. */
export const DEFAULT_PAY_DAY = 10;

/** True when the restaurant pays hourly pay in the month after the work (the default; payDay 0 opts out). */
export function paysNextMonth(w?: Workplace): w is Workplace {
  return !!w && w.payDay !== 0;
}

/** The month whose totals the hourly pay for `workMonth` belongs to. */
export function payCountMonth(w: Workplace | undefined, workMonth: IsoMonth): IsoMonth {
  return paysNextMonth(w) ? shiftMonth(workMonth, 1) : workMonth;
}

/** When the pay for `workMonth` is expected (only for restaurants that pay next month). */
export function expectedPayDate(w: Workplace | undefined, workMonth: IsoMonth): IsoDate | undefined {
  return paysNextMonth(w) ? dayInMonth(shiftMonth(workMonth, 1), w.payDay ?? DEFAULT_PAY_DAY) : undefined;
}

/**
 * One piece of hourly pay. Either the real amount that came (from the payslip / bank),
 * or, until it is entered, the estimate (hours x rate) of one shift.
 */
export interface PayItem {
  workplaceId: string;
  /** The month the work was done in. */
  workMonth: IsoMonth;
  /** The month whose totals it counts in. */
  countMonth: IsoMonth;
  /** The day it counts on: shift day, expected pay day, or the day the money came. */
  date: IsoDate;
  /** Date of the exchange rate to use. */
  rateDate: IsoDate;
  amount: Money;
  /** The real amount (it came), not an estimate. */
  received: boolean;
  /**
   * Whether it is already in your money. Only real pay (it came) is: an estimate is not money you have yet,
   * whether the restaurant pays next month or at the end of this one.
   */
  inBalance: boolean;
  /** An estimate from a restaurant that pays next month, waiting for its pay day ("Pay expected" with a Came button). */
  expected: boolean;
  /** For estimates: the shift it comes from. */
  shift?: Shift;
  /** For real pay: the entry. */
  actual?: ActualPay;
}

/** Every piece of hourly pay in the ledger, with the real amount replacing the estimate where entered. */
export function payItems(ledger: Ledger): PayItem[] {
  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const key = (workplaceId: string, month: IsoMonth) => `${workplaceId}|${month}`;
  const actualKeys = new Set((ledger.actualPay ?? []).map((a) => key(a.workplaceId, a.month)));
  const items: PayItem[] = [];
  for (const a of ledger.actualPay ?? []) {
    const w = places.get(a.workplaceId);
    items.push({
      workplaceId: a.workplaceId,
      workMonth: a.month,
      countMonth: payCountMonth(w, a.month),
      date: a.date,
      rateDate: a.date,
      amount: a.amount,
      received: true,
      inBalance: true,
      expected: false,
      actual: a,
    });
  }
  for (const s of ledger.shifts) {
    const workMonth = s.date.slice(0, 7);
    if (actualKeys.has(key(s.workplaceId, workMonth))) continue;
    const w = places.get(s.workplaceId);
    const next = paysNextMonth(w);
    items.push({
      workplaceId: s.workplaceId,
      workMonth,
      countMonth: payCountMonth(w, workMonth),
      date: next ? expectedPayDate(w, workMonth)! : s.date,
      rateDate: s.date,
      amount: shiftPay(s),
      received: false,
      inBalance: false,
      expected: next,
      shift: s,
    });
  }
  return items;
}

/** The avans paid for one restaurant's work month, oldest first. */
export function advancesFor(ledger: Ledger, workplaceId: string, workMonth: IsoMonth): Advance[] {
  return (ledger.advances ?? [])
    .filter((a) => a.workplaceId === workplaceId && a.month === workMonth)
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** The avans that count as income and in the balance (all but the ones marked as already counted). */
export function countedAdvances(ledger: Ledger): Advance[] {
  return (ledger.advances ?? []).filter((a) => !a.alreadyCounted);
}

/**
 * What is left of `pay` after the avans, never below zero.
 * Undefined when the currencies differ and it can't be worked out without exchange rates.
 */
export function payLeft(pay: Money | undefined, advances: Advance[]): Money | undefined {
  if (!pay || advances.some((a) => a.amount.currency !== pay.currency)) return undefined;
  const taken = advances.reduce((n, a) => n + a.amount.amountMinor, 0);
  return { ...pay, amountMinor: Math.max(0, pay.amountMinor - taken) };
}

/** Hourly pay still expected (not came yet) from restaurants that pay next month, per restaurant and work month. */
export interface ExpectedPay {
  workplaceId: string;
  workMonth: IsoMonth;
  date: IsoDate;
  shifts: Shift[];
}

export function expectedPay(ledger: Ledger): ExpectedPay[] {
  const out = new Map<string, ExpectedPay>();
  for (const p of payItems(ledger)) {
    if (!p.expected || !p.shift) continue;
    const k = `${p.workplaceId}|${p.workMonth}`;
    let e = out.get(k);
    if (!e) out.set(k, (e = { workplaceId: p.workplaceId, workMonth: p.workMonth, date: p.date, shifts: [] }));
    e.shifts.push(p.shift);
  }
  return [...out.values()].sort((a, b) => a.date.localeCompare(b.date));
}
