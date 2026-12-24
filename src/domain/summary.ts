import { convert } from './convert';
import { inMonth, shiftMonth } from './dates';
import { DEFAULT_CURRENCY, zero } from './money';
import { countedAdvances, expectedPayDate, paysNextMonth, payItems, shiftPay } from './pay';
import type { RateProvider } from './rates';
import type { CurrencyCode, IsoDate, IsoMonth, Ledger, Money, RateTable } from './types';

export interface WorkplaceTotals {
  workplaceId: string;
  name: string;
  /** Shifts worked this month. */
  shifts: number;
  hours: number;
  /** Tips from this month's shifts (tips always count on the shift day). */
  cardTips: Money;
  cashTips: Money;
  /** Hourly pay counted this month: what came where entered, otherwise the estimate minus the avans already paid. */
  pay: Money;
  /** Avans received this month (for any month's work), counted as income. */
  advances: Money;
  /** Avans paid for the `payFor` month, which came off its pay. */
  advanceTaken: Money;
  /** The work month the counted pay is for: this month, or last month for restaurants that pay next month. */
  payFor: IsoMonth;
  /** Restaurants that pay next month: when the counted pay is expected. */
  expectedDate?: IsoDate;
  /** True when the real amount was entered ("came"). */
  received: boolean;
  /** When the real amount came. */
  receivedDate?: IsoDate;
  /** Hours x rate for the `payFor` month. */
  estimatedPay: Money;
  /** The real amount, when entered. */
  actualPay?: Money;
  /** actualPay + advanceTaken - estimatedPay, when the real amount is entered. */
  difference?: Money;
  /** Restaurants that pay next month: estimate for this month's hours minus its avans, counted next month. */
  laterPay?: Money;
  laterPayDate?: IsoDate;
  /** pay + avans + tips */
  total: Money;
}

export interface MonthlySummary {
  month: IsoMonth;
  currency: CurrencyCode;
  /** Hours worked this month. */
  hours: number;
  /** Hourly pay counted this month: avans received, real amounts where entered, estimates elsewhere. */
  shiftPay: Money;
  /** Hours x rate for the pay counted this month. */
  estimatedShiftPay: Money;
  /** Part of shiftPay that came (real amounts and avans). */
  receivedPay: Money;
  /** Part of shiftPay still expected from restaurants that pay next month. */
  expectedPay: Money;
  /** Estimate for this month's hours that counts next month, minus the avans already paid for them. */
  laterPay: Money;
  cardTips: Money;
  cashTips: Money;
  otherIncome: Money;
  totalIncome: Money;
  expenses: Money;
  /** totalIncome - expenses */
  net: Money;
  byWorkplace: WorkplaceTotals[];
  expensesByCategory: Record<string, Money>;
  incomeByCategory: Record<string, Money>;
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
  const m = (amountMinor: number): Money => ({ amountMinor, currency });

  const places = new Map(ledger.workplaces.map((w) => [w.id, w]));
  const byWorkplace = new Map<string, WorkplaceTotals>();
  const place = (workplaceId: string): WorkplaceTotals => {
    let w = byWorkplace.get(workplaceId);
    if (!w) {
      const wp = places.get(workplaceId);
      const payFor = paysNextMonth(wp) ? shiftMonth(month, -1) : month;
      w = {
        workplaceId,
        name: wp?.name ?? 'Unknown',
        shifts: 0,
        hours: 0,
        cardTips: zero(currency),
        cashTips: zero(currency),
        pay: zero(currency),
        advances: zero(currency),
        advanceTaken: zero(currency),
        payFor,
        expectedDate: expectedPayDate(wp, payFor),
        received: false,
        estimatedPay: zero(currency),
        total: zero(currency),
      };
      byWorkplace.set(workplaceId, w);
    }
    return w;
  };

  // Estimates (hours x rate) per restaurant and work month, for this month and last month.
  const estimate = new Map<string, number>();
  const prev = shiftMonth(month, -1);
  for (const s of ledger.shifts) {
    if (!inMonth(s.date, month) && !inMonth(s.date, prev)) continue;
    const k = `${s.workplaceId}|${s.date.slice(0, 7)}`;
    estimate.set(k, (estimate.get(k) ?? 0) + to(shiftPay(s), s.date));
  }

  // Avans per restaurant and work month: they come off the pay for that month.
  const taken = new Map<string, number>();
  for (const a of ledger.advances ?? []) {
    if (a.month !== month && a.month !== prev) continue;
    const k = `${a.workplaceId}|${a.month}`;
    taken.set(k, (taken.get(k) ?? 0) + to(a.amount, a.date));
  }

  let hours = 0;
  let card = 0;
  let cash = 0;
  let later = 0;
  for (const s of ledger.shifts) {
    if (!inMonth(s.date, month)) continue;
    const c = to(s.cardTips, s.date);
    const k = to(s.cashTips, s.date);
    hours += s.hours;
    card += c;
    cash += k;
    const w = place(s.workplaceId);
    w.shifts += 1;
    w.hours += s.hours;
    w.cardTips.amountMinor += c;
    w.cashTips.amountMinor += k;
  }

  let pay = 0;
  let received = 0;
  let expected = 0;
  let estimatedCounted = 0;
  for (const a of countedAdvances(ledger)) {
    if (!inMonth(a.date, month)) continue;
    const v = to(a.amount, a.date);
    place(a.workplaceId).advances.amountMinor += v;
    pay += v;
    received += v;
  }
  for (const p of payItems(ledger)) {
    if (p.countMonth !== month) continue;
    const v = to(p.amount, p.rateDate);
    const w = place(p.workplaceId);
    w.payFor = p.workMonth;
    w.pay.amountMinor += v;
    if (p.received) {
      pay += v;
      received += v;
      w.received = true;
      w.actualPay = { amountMinor: (w.actualPay?.amountMinor ?? 0) + v, currency };
      w.receivedDate = p.date;
    }
  }

  for (const w of byWorkplace.values()) {
    const wp = places.get(w.workplaceId);
    w.hours = Math.round(w.hours * 100) / 100;
    w.estimatedPay = m(estimate.get(`${w.workplaceId}|${w.payFor}`) ?? 0);
    estimatedCounted += w.estimatedPay.amountMinor;
    w.advanceTaken = m(taken.get(`${w.workplaceId}|${w.payFor}`) ?? 0);
    if (!w.received) {
      // Only the rest is still to come.
      w.pay = m(Math.max(0, w.pay.amountMinor - w.advanceTaken.amountMinor));
      pay += w.pay.amountMinor;
      expected += w.pay.amountMinor;
    }
    if (w.actualPay) w.difference = m(w.actualPay.amountMinor + w.advanceTaken.amountMinor - w.estimatedPay.amountMinor);
    if (paysNextMonth(wp)) {
      const l = (estimate.get(`${w.workplaceId}|${month}`) ?? 0) - (taken.get(`${w.workplaceId}|${month}`) ?? 0);
      // Last month's work may already have its real amount; this month's work is still an estimate.
      if (l > 0) {
        w.laterPay = m(l);
        w.laterPayDate = expectedPayDate(wp, month);
        later += l;
      }
    }
    w.total = m(w.pay.amountMinor + w.advances.amountMinor + w.cardTips.amountMinor + w.cashTips.amountMinor);
  }

  let other = 0;
  const incomeByCategory: Record<string, Money> = {};
  for (const i of ledger.income) {
    if (!inMonth(i.date, month)) continue;
    const v = to(i.amount, i.date);
    other += v;
    (incomeByCategory[i.category || 'Other'] ??= zero(currency)).amountMinor += v;
  }

  let spent = 0;
  const expensesByCategory: Record<string, Money> = {};
  for (const e of ledger.expenses) {
    if (!inMonth(e.date, month)) continue;
    const v = to(e.amount, e.date);
    spent += v;
    (expensesByCategory[e.category] ??= zero(currency)).amountMinor += v;
  }

  const totalIncome = pay + card + cash + other;
  return {
    month,
    currency,
    hours: Math.round(hours * 100) / 100,
    shiftPay: m(pay),
    estimatedShiftPay: m(estimatedCounted),
    receivedPay: m(received),
    expectedPay: m(expected),
    laterPay: m(later),
    cardTips: m(card),
    cashTips: m(cash),
    otherIncome: m(other),
    totalIncome: m(totalIncome),
    expenses: m(spent),
    net: m(totalIncome - spent),
    byWorkplace: [...byWorkplace.values()].sort((a, b) => b.total.amountMinor - a.total.amountMinor),
    expensesByCategory,
    incomeByCategory,
  };
}

/** Fetches (or reads from cache) the rates for every date the month needs, then summarises. */
export async function monthlySummaryWithRates(
  ledger: Ledger,
  month: IsoMonth,
  provider: RateProvider,
  currency: CurrencyCode = DEFAULT_CURRENCY,
): Promise<MonthlySummary> {
  const needsRates = (m: Money) => m.currency !== currency;
  const prev = shiftMonth(month, -1);
  const dates = new Set<IsoDate>();
  for (const s of ledger.shifts) {
    if ((inMonth(s.date, month) || inMonth(s.date, prev)) && [s.hourlyRate, s.cardTips, s.cashTips].some(needsRates)) {
      dates.add(s.date);
    }
  }
  for (const e of [...ledger.income, ...ledger.expenses]) {
    if (inMonth(e.date, month) && needsRates(e.amount)) dates.add(e.date);
  }
  for (const p of payItems(ledger)) {
    if (p.countMonth === month && needsRates(p.amount)) dates.add(p.rateDate);
  }
  for (const a of ledger.advances ?? []) {
    if ((inMonth(a.date, month) || a.month === month || a.month === prev) && needsRates(a.amount)) dates.add(a.date);
  }
  const tables = new Map<IsoDate, RateTable>();
  await Promise.all([...dates].map(async (d) => tables.set(d, await provider.getRates(d))));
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
