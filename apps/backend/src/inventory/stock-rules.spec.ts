import { crossedMinimum, effectiveMin, suggestedQuantity } from './stock-rules';

describe('stock rules', () => {
  it('detects only the downward crossing of the minimum', () => {
    expect(crossedMinimum(6, 4, 5)).toBe(true);
    expect(crossedMinimum(6, 5, 5)).toBe(true);
    expect(crossedMinimum(4, 3, 5)).toBe(false);
    expect(crossedMinimum(5, 4, 5)).toBe(false);
    expect(crossedMinimum(3, 7, 5)).toBe(false);
    expect(crossedMinimum(6, 4, null)).toBe(false);
    expect(crossedMinimum(1, 0, 0)).toBe(true);
  });

  it('falls back to the business threshold', () => {
    expect(effectiveMin(null, 5)).toBe(5);
    expect(effectiveMin(0, 5)).toBe(0);
    expect(effectiveMin(8, 5)).toBe(8);
  });

  it('suggests up to twice the minimum, minus what is coming', () => {
    expect(suggestedQuantity(2, 5, 0)).toBe(8);
    expect(suggestedQuantity(2, 5, 6)).toBe(2);
    expect(suggestedQuantity(2, 5, 20)).toBe(1);
    expect(suggestedQuantity(0, 0, 0)).toBe(1);
  });
});
