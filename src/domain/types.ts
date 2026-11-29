/** ISO 4217 currency code, e.g. "EUR", "USD". */
export type CurrencyCode = string;

/** Calendar date as YYYY-MM-DD (local, no time zone). */
export type IsoDate = string;

/** Month as YYYY-MM. */
export type IsoMonth = string;

/**
 * An amount of money in minor units (cents for EUR) to avoid floating point
 * drift when summing many entries.
 */
export interface Money {
  amountMinor: number;
  currency: CurrencyCode;
}

/** A place you work shifts at, e.g. a restaurant. */
export interface Workplace {
  id: string;
  name: string;
  /** Default hourly rate, copied onto each new shift. */
  hourlyRate: Money;
  archived?: boolean;
}

export interface Shift {
  id: string;
  workplaceId: string;
  date: IsoDate;
  /** Worked hours, decimals allowed (e.g. 7.5). */
  hours: number;
  /** Rate snapshot for this shift, so changing the workplace rate later does not rewrite history. */
  hourlyRate: Money;
  cardTips: Money;
  cashTips: Money;
  note?: string;
}

/** Income entered directly as an amount (salary, freelance, gifts...). */
export interface IncomeEntry {
  id: string;
  date: IsoDate;
  amount: Money;
  description?: string;
  category?: string;
}

export interface Expense {
  id: string;
  date: IsoDate;
  amount: Money;
  category: string;
  description?: string;
}

/**
 * "On this date I had this much money." The latest one is the starting point
 * for the current balance; enter a new one any time to correct drift.
 */
export interface BalanceSnapshot {
  id: string;
  date: IsoDate;
  amount: Money;
  note?: string;
}

export interface Ledger {
  workplaces: Workplace[];
  shifts: Shift[];
  income: IncomeEntry[];
  expenses: Expense[];
  balances: BalanceSnapshot[];
}

/**
 * Exchange rates for one day, ECB style: how many units of each currency
 * one EUR buys. EUR itself is always 1.
 */
export interface RateTable {
  /** The date the rates were requested for. */
  date: IsoDate;
  /** The business day the rates were actually published for (weekends fall back to Friday). */
  publishedDate: IsoDate;
  base: 'EUR';
  rates: Record<CurrencyCode, number>;
}
