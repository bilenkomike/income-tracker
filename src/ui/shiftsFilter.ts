import { lastDayOfMonth, todayIso, type IsoDate, type IsoMonth, type ShiftFilter } from '../domain';

export type ShiftPeriod = 'month' | 'range' | 'all';

/** What the Shifts screen shows. Kept by the app so other screens can open it already filtered. */
export interface ShiftsFilter {
  workplaceId?: string;
  period: ShiftPeriod;
  month: IsoMonth;
  from: IsoDate;
  to: IsoDate;
  tipsPending?: boolean;
}

export function defaultShiftsFilter(): ShiftsFilter {
  const month = todayIso().slice(0, 7);
  return { period: 'month', month, from: `${month}-01`, to: todayIso() };
}

export function toShiftFilter(f: ShiftsFilter): ShiftFilter {
  const range =
    f.period === 'month' ? { from: `${f.month}-01`, to: lastDayOfMonth(f.month) } : f.period === 'range' ? { from: f.from || undefined, to: f.to || undefined } : {};
  return { workplaceId: f.workplaceId, tipsPending: f.tipsPending || undefined, ...range };
}

