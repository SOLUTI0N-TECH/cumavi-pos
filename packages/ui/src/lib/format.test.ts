import { describe, expect, it } from 'vitest';

import { initialsOf } from '../avatar';
import { pageCountOf } from '../pagination';
import { formatMoney } from './format-money';

describe('formatMoney', () => {
  it('groups thousands with dots and uses a decimal comma', () => {
    expect(formatMoney(1229)).toBe('Bs 1.229,00');
    expect(formatMoney(5.5)).toBe('Bs 5,50');
    expect(formatMoney(1234567.891)).toBe('Bs 1.234.567,89');
  });

  it('puts the minus sign before the currency', () => {
    expect(formatMoney(-12)).toBe('−Bs 12,00');
  });
});

describe('initialsOf', () => {
  it('takes the first letter of the first two words', () => {
    expect(initialsOf('Carla Mamani Quispe')).toBe('CM');
    expect(initialsOf('  illimani  ')).toBe('I');
  });
});

describe('pageCountOf', () => {
  it('rounds up and never returns zero pages', () => {
    expect(pageCountOf(0, 20)).toBe(1);
    expect(pageCountOf(41, 20)).toBe(3);
  });
});
