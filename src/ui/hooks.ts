import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useState } from 'react';
import {
  CachedRateProvider,
  DEFAULT_CURRENCY,
  FrankfurterProvider,
  WithUahProvider,
  convert,
  currentBalanceWithRates,
  monthlySummaryWithRates,
  lastDayOfMonth,
  openingDate,
  todayIso,
  type CurrencyCode,
  type CurrentBalance,
  type IsoMonth,
  type Ledger,
  type Money,
  type MonthlySummary,
  type Planner,
} from '../domain';
import { DexieRateStore, db, loadLedger, loadPlanner } from '../data/db';

export const rateProvider = new CachedRateProvider(new DexieRateStore(), new WithUahProvider(new FrankfurterProvider()));

/** The whole ledger, re-read whenever anything in the database changes. */
export function useLedger(): Ledger | undefined {
  return useLiveQuery(() => loadLedger(), []);
}

/** To-dos and notes, re-read whenever they change. */
export function usePlanner(): Planner | undefined {
  return useLiveQuery(() => loadPlanner(), []);
}

export function useSetting<T>(key: string, fallback: T): [T, (v: T) => Promise<void>] {
  const row = useLiveQuery(() => db.settings.get(key), [key]);
  const value = (row?.value as T | undefined) ?? fallback;
  const set = async (v: T) => {
    await db.settings.put({ key, value: v });
  };
  return [value, set];
}

export function useReportCurrency() {
  return useSetting<CurrencyCode>('reportCurrency', DEFAULT_CURRENCY);
}

interface MonthData {
  summary?: MonthlySummary;
  /** Balance now (or at the end of a past month). */
  balance?: CurrentBalance;
  /** Balance at the start of the month (end of the day before the 1st). No `from` means none was entered. */
  opening?: CurrentBalance;
  /** Balance at the end of the month, only for months that have ended. */
  closing?: CurrentBalance;
  error?: string;
}

export function useMonthData(ledger: Ledger | undefined, month: IsoMonth, currency: CurrencyCode) {
  const [data, setData] = useState<MonthData>({});
  useEffect(() => {
    if (!ledger) return;
    let cancelled = false;
    const today = todayIso();
    const lastDay = lastDayOfMonth(month);
    const asOf = lastDay < today ? lastDay : today;
    Promise.all([
      monthlySummaryWithRates(ledger, month, rateProvider, currency),
      currentBalanceWithRates(ledger, asOf, rateProvider, currency),
      openingDate(month) < today ? currentBalanceWithRates(ledger, openingDate(month), rateProvider, currency) : undefined,
    ])
      .then(([summary, balance, opening]) =>
        !cancelled && setData({ summary, balance, opening, closing: lastDay < today ? balance : undefined }),
      )
      .catch((err: unknown) => {
        if (cancelled) return;
        setData({
          error:
            'Exchange rates could not be loaded. Connect to the internet once so they can be saved for offline use. ' +
            (err instanceof Error ? `(${err.message})` : ''),
        });
      });
    return () => {
      cancelled = true;
    };
  }, [ledger, month, currency]);
  return data;
}

/**
 * Amounts in other currencies converted at the rate of their own date, by entry id.
 * Entries already in `currency`, or without a rate yet, are left out.
 */
export function useConverted(entries: { id: string; date: string; amount: Money }[], currency: CurrencyCode): Map<string, Money> {
  const [converted, setConverted] = useState<Map<string, Money>>(new Map());
  const foreign = entries.filter((e) => e.amount.currency !== currency && e.amount.amountMinor !== 0);
  const key = JSON.stringify([currency, foreign.map((e) => [e.id, e.date, e.amount.amountMinor, e.amount.currency])]);
  useEffect(() => {
    const [target, list] = JSON.parse(key) as [CurrencyCode, [string, string, number, CurrencyCode][]];
    let cancelled = false;
    Promise.all(
      list.map(async ([id, date, amountMinor, from]): Promise<[string, Money] | undefined> => {
        try {
          return [id, convert({ amountMinor, currency: from }, target, await rateProvider.getRates(date))];
        } catch {
          return undefined;
        }
      }),
    ).then((rows) => !cancelled && setConverted(new Map(rows.filter((r) => r !== undefined))));
    return () => {
      cancelled = true;
    };
  }, [key]);
  return converted;
}

export { lastDayOfMonth, shiftMonth } from '../domain';

export function useMonthLabel(month: IsoMonth) {
  return useMemo(() => {
    const [y, m] = month.split('-').map(Number);
    return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(new Date(y, m - 1, 1));
  }, [month]);
}

export function formatDate(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(
    new Date(y, m - 1, d),
  );
}

/** "Dec 10", for places where the weekday would not fit. */
export function formatDay(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d));
}

/** "November 2026" */
export function monthName(month: IsoMonth, withYear = true) {
  const [y, m] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(undefined, withYear ? { month: 'long', year: 'numeric' } : { month: 'long' }).format(new Date(y, m - 1, 1));
}
