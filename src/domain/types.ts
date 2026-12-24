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
  /**
   * Day of the month the hourly pay usually arrives, in the month after the work (e.g. 10 = around the 10th
   * of next month). Not set means the default, day 10. 0 means the pay counts in the same month as the work.
   * Tips always count on the shift day.
   */
  payDay?: number;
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
  /** When the shift was clocked in with the Start button (ISO date-time). */
  startedAt?: string;
  /** When the shift was clocked out with the End button (ISO date-time). */
  endedAt?: string;
  /** Ended with the timer but tips not entered yet. Cleared once tips are saved. */
  tipsPending?: boolean;
}

/** A shift that has been started with the Start button and not ended yet. */
export interface RunningShift {
  workplaceId: string;
  /** ISO date-time the shift started. */
  startedAt: string;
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

export type CategoryKind = 'income' | 'expense';

/** A category you can pick for income or expenses. Entries store the name, so renaming updates them. */
export interface Category {
  id: string;
  kind: CategoryKind;
  name: string;
}

/**
 * The real hourly pay a restaurant paid for a month, from the payslip.
 * Replaces the estimate (hours x rate) for that restaurant and month; tips stay as entered on the shifts.
 * When an avans was paid for the month, this is only the rest that came after it.
 */
export interface ActualPay {
  id: string;
  workplaceId: string;
  /** The month the work was done in. */
  month: IsoMonth;
  amount: Money;
  /** When it was paid (the money came); used for the balance and the exchange rate. */
  date: IsoDate;
  note?: string;
}

/**
 * An avans: part of a month's hourly pay that a restaurant paid early. It comes off the pay still to come
 * for that month, and counts as income and in the balance on the day it was received.
 */
export interface Advance {
  id: string;
  workplaceId: string;
  /** The month of work it is part of the pay for. */
  month: IsoMonth;
  amount: Money;
  /** The day it was received; used for the balance and the exchange rate. */
  date: IsoDate;
  /** Already counted elsewhere (e.g. in the entered balance): only comes off the pay, never added to income or the balance. */
  alreadyCounted?: boolean;
  note?: string;
}

export interface Ledger {
  workplaces: Workplace[];
  shifts: Shift[];
  /** Optional so older backups and callers keep working. */
  actualPay?: ActualPay[];
  /** Optional so older backups and callers keep working. */
  advances?: Advance[];
  income: IncomeEntry[];
  expenses: Expense[];
  balances: BalanceSnapshot[];
  /** Optional so older backups and callers keep working. */
  categories?: Category[];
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
  /** Some extra source (e.g. UAH from the National Bank of Ukraine) failed; fetch again next time. */
  incomplete?: boolean;
}

/** Something to do, optionally by a day. Shown on the To-do screen and on the calendar. */
export interface Todo {
  id: string;
  title: string;
  /** The day it is due (optional). */
  due?: IsoDate;
  done: boolean;
  /** When it was ticked off (ISO date-time). */
  doneAt?: string;
  details?: string;
  /** ISO date-time. */
  createdAt: string;
}

/** A simple text note. A note with a date also shows on that day in the calendar. */
export interface Note {
  id: string;
  text: string;
  date?: IsoDate;
  /** ISO date-time. */
  createdAt: string;
  /** ISO date-time. */
  updatedAt: string;
}

/** To-dos and notes, kept apart from the money ledger. */
export interface Planner {
  todos: Todo[];
  notes: Note[];
}
