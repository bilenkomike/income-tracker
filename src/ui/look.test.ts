import { describe, expect, it } from 'vitest';
import { appendKey, backspace } from './keypad';
import { categoryIcon, placeColor } from './look';

describe('placeColor', () => {
  const places = Array.from({ length: 8 }, (_, i) => ({ id: `place-${i}` }));
  it('gives up to eight restaurants different colors', () => {
    expect(new Set(places.map((p) => placeColor(p.id, places))).size).toBe(8);
  });
  it('still works with more restaurants than colors', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: `p${i}` }));
    for (const p of many) expect(placeColor(p.id, many)).toMatch(/^#/);
  });
  it('has a color for a deleted restaurant', () => {
    expect(placeColor('gone', places)).toMatch(/^#/);
  });
});

describe('categoryIcon', () => {
  it('knows common names and falls back for others', () => {
    expect(categoryIcon('Groceries', 'expense')).toBe('cart');
    expect(categoryIcon('Phone & internet', 'expense')).toBe('phone');
    expect(categoryIcon('Other', 'expense')).toBe('tag');
    expect(categoryIcon('Other', 'income')).toBe('down');
  });
});

describe('keypad', () => {
  const type = (keys: string, digits = 2) => [...keys].reduce((t, k) => appendKey(t, k, digits), '');
  it('types an amount', () => {
    expect(type('12.50')).toBe('12.50');
    expect(type('.5')).toBe('0.5');
    expect(type('007')).toBe('7');
    expect(type('0.05')).toBe('0.05');
  });
  it('allows one decimal point and only as many decimals as the currency has', () => {
    expect(type('1.2.345')).toBe('1.23');
  });
  it('treats a comma that was typed on a keyboard as the decimal point', () => {
    expect(appendKey('12,5', '0', 2)).toBe('12,50');
    expect(appendKey('12,5', '.', 2)).toBe('12,5');
  });
  it('deletes the last digit', () => {
    expect(backspace('12.5')).toBe('12.');
    expect(backspace('')).toBe('');
  });
});
