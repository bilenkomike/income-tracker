import { fractionDigits } from './money';
import type { CurrencyCode, Money, RateTable } from './types';

export class MissingRateError extends Error {
  readonly currency: CurrencyCode;
  readonly date: string;

  constructor(currency: CurrencyCode, date: string) {
    super(`No exchange rate for ${currency} on ${date}`);
    this.currency = currency;
    this.date = date;
  }
}

function rateFor(table: RateTable, currency: CurrencyCode): number {
  if (currency === table.base) return 1;
  const rate = table.rates[currency];
  if (rate === undefined || !(rate > 0)) throw new MissingRateError(currency, table.date);
  return rate;
}

/**
 * Convert money into `target` using one day's EUR-based rate table.
 * Cross rates go through EUR: amount / rate[from] * rate[to].
 */
export function convert(m: Money, target: CurrencyCode, table: RateTable): Money {
  if (m.currency === target) return m;
  const major = m.amountMinor / 10 ** fractionDigits(m.currency);
  const inEur = major / rateFor(table, m.currency);
  const inTarget = inEur * rateFor(table, target);
  return { amountMinor: Math.round(inTarget * 10 ** fractionDigits(target)), currency: target };
}
