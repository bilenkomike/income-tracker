import { describe, expect, it } from 'vitest';
import {
  currentBalance,
  dayInMonth,
  expectedPay,
  money,
  monthlySummary,
  openingDate,
  type Ledger,
  type RateTable,
  type Shift,
} from './index';

const t = (date: string): RateTable => ({ date, publishedDate: date, base: 'EUR', rates: { EUR: 1, USD: 1.25 } });

const shift = (over: Partial<Shift>): Shift => ({
  id: crypto.randomUUID(),
  workplaceId: 'a',
  date: '2026-11-02',
  hours: 8,
  hourlyRate: money(10),
  cardTips: money(0),
  cashTips: money(0),
  ...over,
});

describe('dates', () => {
  it('clamps the pay day to the month and finds the opening date', () => {
    expect(dayInMonth('2027-02', 31)).toBe('2027-02-28');
    expect(dayInMonth('2026-12', 10)).toBe('2026-12-10');
    expect(openingDate('2026-12')).toBe('2026-11-30');
    expect(openingDate('2027-01')).toBe('2026-12-31');
  });
});

describe('hourly pay that comes next month', () => {
  const ledger: Ledger = {
    workplaces: [
      { id: 'a', name: 'Next month', hourlyRate: money(10), payDay: 10 },
      { id: 'b', name: 'Same month', hourlyRate: money(12), payDay: 0 },
    ],
    shifts: [
      shift({ workplaceId: 'a', date: '2026-10-20', hours: 10, cardTips: money(7) }),
      shift({ workplaceId: 'a', date: '2026-11-02', hours: 8, cardTips: money(20), cashTips: money(5) }),
      shift({ workplaceId: 'b', date: '2026-11-03', hours: 5, hourlyRate: money(12) }),
    ],
    income: [],
    expenses: [],
    balances: [],
  };

  it('counts tips on the shift day but the hours in the next month', () => {
    const nov = monthlySummary(ledger, '2026-11', t);
    const a = nov.byWorkplace.find((w) => w.workplaceId === 'a')!;
    expect(a.hours).toBe(8);
    expect(a.cardTips).toEqual(money(20));
    expect(a.cashTips).toEqual(money(5));
    // October's 10 h are expected on 10 November.
    expect(a.payFor).toBe('2026-10');
    expect(a.expectedDate).toBe('2026-11-10');
    expect(a.pay).toEqual(money(100));
    expect(a.received).toBe(false);
    // November's 8 h come in December.
    expect(a.laterPay).toEqual(money(80));
    expect(a.laterPayDate).toBe('2026-12-10');
    // Not came yet: October's pay from A and November's estimate from B.
    expect(nov.expectedPay).toEqual(money(160));
    expect(nov.laterPay).toEqual(money(80));
    // Same-month restaurant unchanged.
    expect(nov.byWorkplace.find((w) => w.workplaceId === 'b')!.pay).toEqual(money(60));
    expect(nov.totalIncome).toEqual(money(100 + 60 + 25));

    const dec = monthlySummary(ledger, '2026-12', t);
    expect(dec.shiftPay).toEqual(money(80));
    expect(dec.cardTips).toEqual(money(0));
  });

  it('uses the exact amount once it came, and compares with the estimate', () => {
    const l: Ledger = {
      ...ledger,
      actualPay: [{ id: 'p', workplaceId: 'a', month: '2026-10', amount: money(95), date: '2026-11-12' }],
    };
    const a = monthlySummary(l, '2026-11', t).byWorkplace.find((w) => w.workplaceId === 'a')!;
    expect(a.received).toBe(true);
    expect(a.receivedDate).toBe('2026-11-12');
    expect(a.pay).toEqual(money(95));
    expect(a.estimatedPay).toEqual(money(100));
    expect(a.difference).toEqual(money(-5));
    expect(expectedPay(l).map((e) => e.workMonth)).toEqual(['2026-11']);
  });

  it('adds pay to the balance only when it came', () => {
    const l: Ledger = { ...ledger, balances: [{ id: 'b', date: '2026-10-31', amount: money(1000) }] };
    // Tips from 2 Nov only: no hourly pay has come yet, estimates are not money you have.
    expect(currentBalance(l, '2026-11-30', t).balance).toEqual(money(1000 + 25));
    const came: Ledger = {
      ...l,
      actualPay: [{ id: 'p', workplaceId: 'a', month: '2026-10', amount: money(125, 'USD'), date: '2026-11-12' }],
    };
    expect(currentBalance(came, '2026-11-11', t).balance).toEqual(money(1000 + 25));
    expect(currentBalance(came, '2026-11-30', t).balance).toEqual(money(1000 + 25 + 100));
  });

  it('treats a restaurant with no pay day set as paying next month on day 10', () => {
    const l: Ledger = { ...ledger, workplaces: [{ id: 'a', name: 'Old', hourlyRate: money(10) }] };
    const dec = monthlySummary({ ...l, shifts: [shift({ workplaceId: 'a', date: '2026-12-02', hours: 10, cashTips: money(17.5) })] }, '2026-12', t);
    // December's hours are not December income; only the tips are.
    expect(dec.shiftPay).toEqual(money(0));
    expect(dec.totalIncome).toEqual(money(17.5));
    expect(dec.byWorkplace[0].laterPay).toEqual(money(100));
    expect(dec.byWorkplace[0].laterPayDate).toBe('2027-01-10');
  });

  it('matches start + tips + other income − expenses, as Michael checks it by hand', () => {
    const l: Ledger = {
      workplaces: [{ id: 'g', name: 'Gongu', hourlyRate: money(4.35), payDay: 0 }],
      shifts: [
        shift({ workplaceId: 'g', date: '2026-12-01', hours: 13.55, hourlyRate: money(4.35), cashTips: money(17.5) }),
        shift({ workplaceId: 'g', date: '2026-12-02', hours: 10.48, hourlyRate: money(4.35) }),
      ],
      income: [{ id: 'i', date: '2026-12-02', amount: money(25.43) }],
      expenses: [{ id: 'e', date: '2026-12-02', amount: money(1.4), category: 'Coffee' }],
      balances: [{ id: 'o', date: '2026-11-30', amount: money(463.41) }],
    };
    expect(currentBalance(l, '2026-12-02', t).balance).toEqual(money(463.41 + 17.5 + 25.43 - 1.4));
  });

  it('starts from a balance entered mid-month, which hides everything up to and including its day', () => {
    // Michael's phone on 2 Dec: Gongu pays on day 20 of next month, opening €463.41, plus a balance of
    // €448.41 entered for 1 Dec. The balance starts from the 1 Dec one, so the 1 Dec cash tips are
    // treated as already in it: 448.41 + 25.43 - 1.40 = 472.44 instead of 504.94.
    const l: Ledger = {
      workplaces: [{ id: 'g', name: 'Gongu', hourlyRate: money(4.35), payDay: 20 }],
      shifts: [
        shift({ workplaceId: 'g', date: '2026-12-01', hours: 13.55, hourlyRate: money(4.35), cashTips: money(17.5) }),
        shift({ workplaceId: 'g', date: '2026-12-02', hours: 10.48, hourlyRate: money(4.35), tipsPending: true }),
      ],
      income: [{ id: 'i', date: '2026-12-02', amount: money(25.43) }],
      expenses: [{ id: 'e', date: '2026-12-02', amount: money(1.4), category: 'Coffee' }],
      balances: [
        { id: 'o', date: '2026-11-30', amount: money(463.41) },
        { id: 'x', date: '2026-12-01', amount: money(448.41) },
      ],
    };
    const b = currentBalance(l, '2026-12-02', t);
    expect(b.from?.id).toBe('x');
    expect(b.balance).toEqual(money(472.44));
    const withoutMidMonth = { ...l, balances: l.balances.filter((x) => x.id === 'o') };
    expect(currentBalance(withoutMidMonth, '2026-12-02', t).balance).toEqual(money(504.94));
  });

  it('groups income by category', () => {
    const l: Ledger = {
      ...ledger,
      income: [
        { id: 'i1', date: '2026-11-04', amount: money(50), category: 'Gift' },
        { id: 'i2', date: '2026-11-05', amount: money(30) },
      ],
    };
    const s = monthlySummary(l, '2026-11', t);
    expect(s.incomeByCategory).toEqual({ Gift: money(50), Other: money(30) });
  });
});
