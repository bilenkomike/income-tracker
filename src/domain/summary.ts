import { convert } from './convert';
import { DEFAULT_CURRENCY, zero } from './money';
import type { RateProvider } from './rates';
import type { CurrencyCode, IsoDate, IsoMonth, Ledger, Money, RateTable, Shift } from './types';

export interface WorkplaceTotals {
  workplaceId: string;
  name: string;
  shifts: number;
  hours: number;
  /** Hourly pay used in the totals: the actual pay when entered, otherwise the estimate. */
  pay: Money;
  /** Hours x rate from the shifts. */
  estimatedPay: Money;
  /** From the payslip, when entered. */
  actualPay?: Money;
  /** actualPay - estimatedPay, when the actual pay is entered. */
  difference?: Money;
  cardTips: Money;
  cashTips: Money;
  total: Money;
}

export interface MonthlySummary {
  month: IsoMonth;
  currency: CurrencyCode;
  hours: number;
  /** Hourly pay in the totals: actual pay where entered, the estimate elsewhere. */
  shiftPay: Money;
  /** Hourly pay from hours x rate only. */
  estimatedShiftPay: Money;
  cardTips: Money;
  cashTips: Money;
  otherIncome: Money;
  totalIncome: Money;
  expenses: Money;
  /** totalIncome - expenses */
  net: Money;
  byWorkplace: WorkplaceTotals[];
  expensesByCategory: Record<string, Money>;
}

export function inMonth(date: IsoDate, month: IsoMonth): boolean {
  return date.startsWith(`${month}-`);
}

/** Pay for one shift in the shift's own currency: hours x hourly rate, rounded to the cent. */
export function shiftPay(shift: Shift): Money {
  return {
    amountMinor: Math.round(shift.hours * shift.hourlyRate.amountMinor),
    currency: shift.hourlyRate.currency,
  };
}

/** Every distinct date in the month that has at least one entry. */
export function datesInMonth(ledger: Ledger, month: IsoMonth): IsoDate[] {
  const dates = new Set<IsoDate>();
  for (const e of [...ledger.shifts, ...ledger.income, ...ledger.expenses]) {
    if (inMonth(e.date, month)) dates.add(e.date);
  }
  return [...dates].sort();
}

/**
 * Totals for one month, every amount converted into `currency` at the rate of
 * the entry's own date, so a closed month never changes when rates move.
 */
export function monthlySummary(
  ledger: Ledger,
  month: IsoMonth,
  ratesByDate: (date: IsoDate) => RateTable,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): MonthlySummary {
  const to = (m: Money, date: IsoDate) =>
    m.currency === currency ? m.amountMinor : convert(m, currency, ratesByDate(date)).amountMinor;

  const names = new Map(ledger.workplaces.map((w) => [w.id, w.name]));
  const byWorkplace = new Map<string, WorkplaceTotals>();
  const place = (workplaceId: string): WorkplaceTotals => {
    let w = byWorkplace.get(workplaceId);
    if (!w) {
      w = {
        workplaceId,
        name: names.get(workplaceId) ?? 'Unknown',
        shifts: 0,
        hours: 0,
        pay: zero(currency),
        estimatedPay: zero(currency),
        cardTips: zero(currency),
        cashTips: zero(currency),
        total: zero(currency),
      };
      byWorkplace.set(workplaceId, w);
    }
    return w;
  };
  let hours = 0;
  let estimated = 0;
  let card = 0;
  let cash = 0;

  for (const s of ledger.shifts) {
    if (!inMonth(s.date, month)) continue;
    const p = to(shiftPay(s), s.date);
    const c = to(s.cardTips, s.date);
    const k = to(s.cashTips, s.date);
    hours += s.hours;
    estimated += p;
    card += c;
    cash += k;

    const w = place(s.workplaceId);
    w.shifts += 1;
    w.hours += s.hours;
    w.estimatedPay.amountMinor += p;
    w.cardTips.amountMinor += c;
    w.cashTips.amountMinor += k;
  }

  for (const a of ledger.actualPay ?? []) {
    if (a.month !== month) continue;
    const w = place(a.workplaceId);
    w.actualPay = { amountMinor: (w.actualPay?.amountMinor ?? 0) + to(a.amount, a.date), currency };
  }

  let pay = 0;
  for (const w of byWorkplace.values()) {
    w.hours = Math.round(w.hours * 100) / 100;
    w.pay = w.actualPay ? { ...w.actualPay } : { ...w.estimatedPay };
    if (w.actualPay) w.difference = { amountMinor: w.actualPay.amountMinor - w.estimatedPay.amountMinor, currency };
    w.total = { amountMinor: w.pay.amountMinor + w.cardTips.amountMinor + w.cashTips.amountMinor, currency };
    pay += w.pay.amountMinor;
  }

  let other = 0;
  for (const i of ledger.income) {
    if (inMonth(i.date, month)) other += to(i.amount, i.date);
  }

  let spent = 0;
  const expensesByCategory: Record<string, Money> = {};
  for (const e of ledger.expenses) {
    if (!inMonth(e.date, month)) continue;
    const v = to(e.amount, e.date);
    spent += v;
    (expensesByCategory[e.category] ??= zero(currency)).amountMinor += v;
  }

  const m = (amountMinor: number): Money => ({ amountMinor, currency });
  const totalIncome = pay + card + cash + other;
  return {
    month,
    currency,
    hours: Math.round(hours * 100) / 100,
    shiftPay: m(pay),
    estimatedShiftPay: m(estimated),
    cardTips: m(card),
    cashTips: m(cash),
    otherIncome: m(other),
    totalIncome: m(totalIncome),
    expenses: m(spent),
    net: m(totalIncome - spent),
    byWorkplace: [...byWorkplace.values()].sort((a, b) => b.total.amountMinor - a.total.amountMinor),
    expensesByCategory,
  };
}

/** Fetches (or reads from cache) the rates for every date in the month, then summarises. */
export async function monthlySummaryWithRates(
  ledger: Ledger,
  month: IsoMonth,
  provider: RateProvider,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): Promise<MonthlySummary> {
  const needsRates = (m: Money) => m.currency !== currency;
  const dates = new Set<IsoDate>();
  for (const s of ledger.shifts) {
    if (inMonth(s.date, month) && [s.hourlyRate, s.cardTips, s.cashTips].some(needsRates)) {
      dates.add(s.date);
    }
  }
  for (const e of [...ledger.income, ...ledger.expenses]) {
    if (inMonth(e.date, month) && needsRates(e.amount)) dates.add(e.date);
  }
  for (const a of ledger.actualPay ?? []) {
    if (a.month === month && needsRates(a.amount)) dates.add(a.date);
  }
  const tables = new Map<IsoDate, RateTable>();
  await Promise.all(
    [...dates].map(async (d) => tables.set(d, await provider.getRates(d))),
  );
  return monthlySummary(
    ledger,
    month,
    (d) => {
      const t = tables.get(d);
      if (!t) throw new Error(`Rates for ${d} were not loaded`);
      return t;
    },
    currency,
  );
}
