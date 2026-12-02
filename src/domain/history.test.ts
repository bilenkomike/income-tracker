import { describe, expect, it } from 'vitest';
import { money, workplaceHistory, type Ledger } from './index';

describe('workplaceHistory', () => {
  const s = (id: string, date: string, hours: number, cash = 0) => ({
    id, workplaceId: 'g', date, hours, hourlyRate: money(4.35), cardTips: money(0), cashTips: money(cash),
  });
  const ledger: Ledger = {
    workplaces: [{ id: 'g', name: 'Gongu', hourlyRate: money(4.35), payDay: 20 }, { id: 'o', name: 'Other', hourlyRate: money(9) }],
    shifts: [s('a', '2026-11-10', 8, 10), s('b', '2026-12-01', 13.55, 17.5), s('c', '2026-12-02', 10.48),
      { ...s('d', '2026-12-02', 5), workplaceId: 'o' }],
    actualPay: [{ id: 'p', workplaceId: 'g', month: '2026-11', amount: money(35), date: '2026-12-20' }],
    income: [], expenses: [], balances: [],
  };

  it('groups one restaurant by work month, newest first, with pay came or expected', () => {
    const h = workplaceHistory(ledger, 'g');
    expect(h.map((m) => m.month)).toEqual(['2026-12', '2026-11']);
    expect(h[0].shifts.map((x) => x.id)).toEqual(['c', 'b']);
    expect(h[0].hours).toBe(24.03);
    expect(h[0].cashTips).toEqual(money(17.5));
    expect(h[0].estimatedPay).toEqual(money(104.53));
    expect(h[0].expectedDate).toBe('2027-01-20');
    expect(h[1].actual?.amount).toEqual(money(35));
    expect(h[1].expectedDate).toBeUndefined();
  });
});
