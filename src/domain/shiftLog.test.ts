import { describe, expect, it } from 'vitest';
import { localTime, money, shiftLog, shiftTimesOn, type Ledger, type Shift } from './index';

const s = (id: string, workplaceId: string, date: string, hours: number, extra: Partial<Shift> = {}): Shift => ({
  id, workplaceId, date, hours, hourlyRate: money(5), cardTips: money(0), cashTips: money(0), ...extra,
});

const ledger: Ledger = {
  workplaces: [{ id: 'sa', name: 'Sakhli', hourlyRate: money(5) }, { id: 'g', name: 'Gongu', hourlyRate: money(4.35) }],
  shifts: [
    s('a', 'sa', '2026-11-30', 8, { cashTips: money(10) }),
    s('b', 'sa', '2026-12-01', 7.5, { startedAt: '2026-12-01T09:00:00.000Z', endedAt: '2026-12-01T16:30:00.000Z', cardTips: money(4) }),
    s('c', 'g', '2026-12-01', 4, { startedAt: '2026-12-01T18:00:00.000Z', endedAt: '2026-12-01T22:00:00.000Z', hourlyRate: money(4.35) }),
    s('d', 'sa', '2026-12-10', 6, { tipsPending: true }),
  ],
  income: [], expenses: [], balances: [],
};

describe('shiftLog', () => {
  it('lists every shift newest first, later start first on the same day', () => {
    const log = shiftLog(ledger);
    expect(log.shifts.map((x) => x.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(log.hours).toBe(25.5);
    expect(log.timed).toBe(2);
  });

  it('filters by restaurant and date range, with totals', () => {
    const log = shiftLog(ledger, { workplaceId: 'sa', from: '2026-12-01', to: '2026-12-31' });
    expect(log.shifts.map((x) => x.id)).toEqual(['d', 'b']);
    expect(log.hours).toBe(13.5);
    expect(log.pay).toEqual(money(67.5));
    expect(log.cardTips).toEqual(money(4));
    expect(log.cashTips).toEqual(money(0));
  });

  it('filters shifts waiting for tips', () => {
    expect(shiftLog(ledger, { tipsPending: true }).shifts.map((x) => x.id)).toEqual(['d']);
  });

  it('does not touch the ledger', () => {
    const before = JSON.stringify(ledger);
    shiftLog(ledger, { workplaceId: 'g' });
    expect(JSON.stringify(ledger)).toBe(before);
  });
});

describe('shiftTimesOn', () => {
  it('turns typed times into date-times on the shift day', () => {
    const t = shiftTimesOn('2026-12-05', '10:00', '18:30')!;
    expect(localTime(t.startedAt)).toBe('10:00');
    expect(localTime(t.endedAt)).toBe('18:30');
    expect(new Date(t.endedAt).getTime() - new Date(t.startedAt).getTime()).toBe(8.5 * 3600000);
  });

  it('moves an end past midnight to the next day', () => {
    const t = shiftTimesOn('2026-12-05', '18:00', '02:00')!;
    expect(new Date(t.endedAt).getDate()).toBe(6);
    expect(new Date(t.endedAt).getTime() - new Date(t.startedAt).getTime()).toBe(8 * 3600000);
  });

  it('needs both times', () => {
    expect(shiftTimesOn('2026-12-05', '', '02:00')).toBeUndefined();
    expect(shiftTimesOn('2026-12-05', '10:00', '')).toBeUndefined();
  });
});
