import { describe, expect, it } from 'vitest';
import { hoursBetween, parseAmount } from './parse';

describe('parseAmount', () => {
  it('accepts comma or dot decimals and empty as 0', () => {
    expect(parseAmount('12,50')).toBe(12.5);
    expect(parseAmount(' 7.25 ')).toBe(7.25);
    expect(parseAmount('')).toBe(0);
    expect(parseAmount('12abc')).toBeNaN();
  });
});

describe('hoursBetween', () => {
  it('handles normal and overnight shifts', () => {
    expect(hoursBetween('10:00', '18:30')).toBe(8.5);
    expect(hoursBetween('18:00', '02:00')).toBe(8);
    expect(hoursBetween('', '02:00')).toBeUndefined();
  });
});
