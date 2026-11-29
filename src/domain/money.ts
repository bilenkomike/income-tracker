import type { CurrencyCode, Money } from './types';

export const DEFAULT_CURRENCY: CurrencyCode = 'EUR';

const fractionDigitsCache = new Map<CurrencyCode, number>();

/** Number of decimal places a currency uses (EUR 2, JPY 0, ...). */
export function fractionDigits(currency: CurrencyCode): number {
  const cached = fractionDigitsCache.get(currency);
  if (cached !== undefined) return cached;
  let digits = 2;
  try {
    digits =
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
  } catch {
    digits = 2;
  }
  fractionDigitsCache.set(currency, digits);
  return digits;
}

/** Build Money from a human amount such as 12.5 (EUR) -> 1250 minor units. */
export function money(amount: number, currency: CurrencyCode = DEFAULT_CURRENCY): Money {
  return { amountMinor: Math.round(amount * 10 ** fractionDigits(currency)), currency };
}

export function zero(currency: CurrencyCode = DEFAULT_CURRENCY): Money {
  return { amountMinor: 0, currency };
}

/** Convert minor units back to a human number, e.g. 1250 -> 12.5. */
export function toMajor(m: Money): number {
  return m.amountMinor / 10 ** fractionDigits(m.currency);
}

export function add(a: Money, b: Money): Money {
  if (a.currency !== b.currency) {
    throw new Error(`Cannot add ${a.currency} and ${b.currency} without converting first`);
  }
  return { amountMinor: a.amountMinor + b.amountMinor, currency: a.currency };
}

export function formatMoney(m: Money, locale?: string): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency: m.currency }).format(
    toMajor(m),
  );
}
