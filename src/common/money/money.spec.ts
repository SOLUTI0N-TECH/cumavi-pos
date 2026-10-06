import { centsToNumber, fromCents, prorate, toCents } from './money';

describe('money', () => {
  it('converts amounts to cents without float errors', () => {
    expect(toCents('12.5')).toBe(1250);
    expect(toCents('0.1')).toBe(10);
    expect(toCents(1229)).toBe(122900);
    expect(toCents('-3.05')).toBe(-305);
    expect(() => toCents('1.005')).toThrow();
  });

  it('formats cents back', () => {
    expect(fromCents(1250)).toBe('12.50');
    expect(fromCents(5)).toBe('0.05');
    expect(fromCents(-305)).toBe('-3.05');
    expect(centsToNumber(122900)).toBe(1229);
  });

  it('prorates a discount by the largest remainder', () => {
    // Bs 10 de descuento sobre líneas de Bs 100 y Bs 50 → 6,67 + 3,33
    expect(prorate(1000, [10000, 5000])).toEqual([667, 333]);
    // Partes iguales
    expect(prorate(1000, [8900, 8900])).toEqual([500, 500]);
    // El residuo va al índice menor en empates
    expect(prorate(100, [1, 1, 1])).toEqual([34, 33, 33]);
  });

  it('always adds up to the total', () => {
    const weights = [333, 777, 1, 9999, 12];
    for (const total of [0, 1, 99, 1000, 123457]) {
      const parts = prorate(total, weights);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(total);
    }
  });

  it('returns zeros when every weight is zero', () => {
    expect(prorate(500, [0, 0])).toEqual([0, 0]);
  });
});
