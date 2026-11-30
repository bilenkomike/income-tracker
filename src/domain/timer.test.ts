import { describe, expect, it } from 'vitest';
import { finishShift, formatElapsed, hoursWorked, shiftsAwaitingTips, withStartTime } from './timer';
import type { Shift, Workplace } from './types';

const place: Workplace = { id: 'w1', name: 'Bistro', hourlyRate: { amountMinor: 1250, currency: 'EUR' } };

describe('shift timer', () => {
  it('counts worked hours to the minute', () => {
    expect(hoursWorked('2026-11-30T17:00:00Z', '2026-11-30T23:30:00Z')).toBe(6.5);
    expect(hoursWorked('2026-11-30T17:00:00Z', '2026-11-30T17:20:29Z')).toBe(0.33);
    expect(hoursWorked('2026-11-30T17:00:00Z', '2026-11-30T16:00:00Z')).toBe(0);
  });

  it('handles shifts past midnight and dates them on the start day', () => {
    const start = new Date(2026, 10, 30, 18, 0).toISOString();
    const end = new Date(2026, 11, 1, 1, 15).toISOString();
    const s = finishShift({ workplaceId: 'w1', startedAt: start }, place, end, 'id1');
    expect(s.date).toBe('2026-11-30');
    expect(s.hours).toBe(7.25);
    expect(s.hourlyRate).toEqual(place.hourlyRate);
    expect(s.tipsPending).toBe(true);
    expect(s.cardTips).toEqual({ amountMinor: 0, currency: 'EUR' });
  });

  it('formats elapsed time', () => {
    expect(formatElapsed('2026-11-30T17:00:00Z', new Date('2026-11-30T20:07:59Z'))).toBe('3:07');
  });

  it('moves a forgotten start time to the latest past moment', () => {
    const now = new Date(2026, 11, 1, 1, 0);
    expect(new Date(withStartTime('23:30', now)).getDate()).toBe(30);
    expect(new Date(withStartTime('00:15', now)).getDate()).toBe(1);
  });

  it('lists shifts waiting for tips, oldest first', () => {
    const base = { workplaceId: 'w1', hours: 1, hourlyRate: place.hourlyRate, cardTips: place.hourlyRate, cashTips: place.hourlyRate };
    const shifts: Shift[] = [
      { ...base, id: 'a', date: '2026-11-29', tipsPending: true },
      { ...base, id: 'b', date: '2026-11-28' },
      { ...base, id: 'c', date: '2026-11-27', tipsPending: true },
    ];
    expect(shiftsAwaitingTips(shifts).map((s) => s.id)).toEqual(['c', 'a']);
  });
});
