/** Currencies offered in the pickers. EUR is the default. UAH rates come from the National Bank of Ukraine, the rest from the ECB. */
export const CURRENCIES = ['EUR', 'USD', 'GBP', 'UAH'];

/** The picker list, plus `current` if an older entry was saved in a currency no longer offered, so it still shows correctly. */
export function currencyOptions(current?: string): string[] {
  return current && !CURRENCIES.includes(current) ? [...CURRENCIES, current] : CURRENCIES;
}

export const DEFAULT_EXPENSE_CATEGORIES = [
  'Rent', 'Groceries', 'Eating out', 'Transport', 'Utilities', 'Phone & internet', 'Health',
  'Shopping', 'Fun', 'Travel', 'Subscriptions', 'Other',
];
