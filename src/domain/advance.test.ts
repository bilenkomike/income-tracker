import { describe, expect, it } from 'vitest';
import { calendarMonth, currentBalance, money, monthlySummary, monthlySummaryWithRates, payLeft, workplaceHistory, type Advance, type Ledger, type RateTable } from './index';

const t = (date: string): RateTable => ({ date, publishedDate: date, base: 'EUR', rates: { EUR: 1, USD: 1.25 } });
const avans = (over: Partial<Advance> = {}): Advance => ({ id: 'v', workplaceId: 'a', month: '2026-12', amount: money(200), date: '2026-12-20', ...over });

/** 50 h x €10 in December, paid around 10 January. */
const ledger = (advances: Advance[], over: Partial<Ledger> = {}): Ledger => ({
  workplaces: [{ id: 'a', name: 'Gongu', hourlyRate: money(10), payDay: 10 }],
  shifts: [{ id: 's', workplaceId: 'a', date: '2026-12-05', hours: 50, hourlyRate: money(10), cardTips: money(0), cashTips: money(0) }],
  income: [],
  expenses: [],
  balances: [{ id: 'b', date: '2026-11-30', amount: money(1000) }],
  advances,
  ...over,
});
const rest = { id: 'p', workplaceId: 'a', month: '2026-12', amount: money(310), date: '2027-01-11' };

describe('avans', () => {
  it('is income on the day it came and comes off the pay expected next month', () => {
    const l = ledger([avans()]);
    const dec = monthlySummary(l, '2026-12', t);
    expect(dec.totalIncome).toEqual(money(200));
    expect(dec.receivedPay).toEqual(money(200));
    expect(dec.expectedPay).toEqual(money(0));
    expect(dec.laterPay).toEqual(money(300));
    const jan = monthlySummary(l, '2027-01', t);
    expect(jan.totalIncome).toEqual(money(300));
    expect(jan.expectedPay).toEqual(money(300));
    expect(currentBalance(l, '2026-12-19', t).balance).toEqual(money(1000));
    const b = currentBalance(l, '2026-12-31', t);
    expect(b.balance).toEqual(money(1200));
    expect(b.advancesSince).toEqual(money(200));
  });

  it('is not counted twice when the rest comes', () => {
    const l = ledger([avans()], { actualPay: [rest] });
    const jan = monthlySummary(l, '2027-01', t);
    expect(jan.totalIncome).toEqual(money(310));
    // 200 + 310 is 10 more than the 500 estimate.
    expect(jan.byWorkplace[0].difference).toEqual(money(10));
    expect(currentBalance(l, '2027-01-31', t).balance).toEqual(money(1510));
  });

  it('already counted: only comes off the next pay, never income or balance', () => {
    const l = ledger([avans({ alreadyCounted: true })]);
    const dec = monthlySummary(l, '2026-12', t);
    expect(dec.totalIncome).toEqual(money(0));
    expect(dec.laterPay).toEqual(money(300));
    expect(monthlySummary(l, '2027-01', t).totalIncome).toEqual(money(300));
    expect(currentBalance(l, '2026-12-31', t).balance).toEqual(money(1000));
    expect(currentBalance({ ...l, actualPay: [rest] }, '2027-01-31', t).balance).toEqual(money(1310));
  });

  it('works for a restaurant that pays in the same month', () => {
    const l = ledger([avans()], { workplaces: [{ id: 'a', name: 'Gongu', hourlyRate: money(10), payDay: 0 }] });
    const dec = monthlySummary(l, '2026-12', t);
    expect(dec.totalIncome).toEqual(money(500));
    expect(dec.expectedPay).toEqual(money(300));
  });

  it('never makes the expected pay negative, and adds several up', () => {
    const l = ledger([avans({ amount: money(400) }), avans({ id: 'v2', amount: money(300) })]);
    expect(monthlySummary(l, '2026-12', t).laterPay).toEqual(money(0));
    expect(monthlySummary(l, '2027-01', t).totalIncome).toEqual(money(0));
    expect(payLeft(money(500), l.advances!)).toEqual(money(0));
  });

  it('converts an avans in another currency at the rate of its day', async () => {
    const l = ledger([avans({ amount: money(125, 'USD') })]);
    const asked: string[] = [];
    const provider = { getRates: async (d: string) => (asked.push(d), t(d)) };
    expect((await monthlySummaryWithRates(l, '2027-01', provider)).expectedPay).toEqual(money(400));
    expect((await monthlySummaryWithRates(l, '2026-12', provider)).totalIncome).toEqual(money(100));
    expect(new Set(asked)).toEqual(new Set(['2026-12-20']));
    expect(payLeft(money(500), l.advances!)).toBeUndefined();
  });

  it('shows on its day in the calendar and in the restaurant history', () => {
    const l = ledger([avans()]);
    expect(calendarMonth(l, { todos: [], notes: [] }, '2026-12').get('2026-12-20')!.advances).toHaveLength(1);
    expect(workplaceHistory(l, 'a')[0].estimatedLeft).toEqual(money(300));
    expect(workplaceHistory({ ...l, shifts: [] }, 'a')[0].advances).toHaveLength(1);
  });
});
