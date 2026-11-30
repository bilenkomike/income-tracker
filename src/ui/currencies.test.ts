import { describe, expect, it } from 'vitest';
import { CURRENCIES, currencyOptions } from './currencies';

describe('currency picker', () => {
  it('offers EUR first, then USD, GBP and UAH', () => {
    expect(CURRENCIES).toEqual(['EUR', 'USD', 'GBP', 'UAH']);
  });

  it('keeps an older entry currency visible', () => {
    expect(currencyOptions('PLN')).toEqual(['EUR', 'USD', 'GBP', 'UAH', 'PLN']);
    expect(currencyOptions('USD')).toEqual(CURRENCIES);
  });
});
