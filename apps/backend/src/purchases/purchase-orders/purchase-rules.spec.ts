import {
  amountDueCents,
  purchaseTotals,
  receivedValueCents,
} from './purchase-rules';

describe('purchaseTotals (COM-R2)', () => {
  it('adds lines, takes the discount and adds the tax', () => {
    const totals = purchaseTotals(
      [
        { quantity: 10, unitCostCents: 2000, discountCents: 0 },
        { quantity: 3, unitCostCents: 1000, discountCents: 500 },
      ],
      1000,
      300,
    );
    expect(totals.subtotalCents).toBe(22500);
    expect(totals.totalCents).toBe(21800);
    expect(totals.lines.map((l) => l.lineTotalCents)).toEqual([20000, 2500]);
    // Σ partes = total, aunque los centavos no se dividan exacto.
    expect(totals.lines.reduce((sum, l) => sum + l.allocatedCents, 0)).toBe(
      21800,
    );
  });

  it('gives each unit its effective cost', () => {
    const totals = purchaseTotals(
      [{ quantity: 3, unitCostCents: 1000, discountCents: 0 }],
      100,
      0,
    );
    expect(totals.lines[0]).toEqual({
      lineTotalCents: 3000,
      allocatedCents: 2900,
      effectiveUnitCostCents: 967,
    });
  });

  it('rejects discounts out of range and negative costs', () => {
    const codeOf = (fn: () => unknown): string | undefined => {
      try {
        fn();
      } catch (error) {
        return (error as { code?: string }).code;
      }
      return undefined;
    };
    const line = { quantity: 2, unitCostCents: 1000, discountCents: 0 };
    expect(
      codeOf(() => purchaseTotals([{ ...line, discountCents: 2001 }], 0, 0)),
    ).toBe('invalidDiscount');
    expect(codeOf(() => purchaseTotals([line], 2001, 0))).toBe(
      'invalidDiscount',
    );
    expect(
      codeOf(() => purchaseTotals([{ ...line, unitCostCents: -1 }], 0, 0)),
    ).toBe('negativeCostPrice');
    expect(codeOf(() => purchaseTotals([line], 0, -1))).toBe(
      'validationFailed',
    );
  });
});

describe('receivedValueCents', () => {
  it('is proportional and exact when everything arrives', () => {
    expect(receivedValueCents(2900, 3, 1)).toBe(967);
    expect(receivedValueCents(2900, 3, 2)).toBe(1933);
    expect(receivedValueCents(2900, 3, 3)).toBe(2900);
  });
});

describe('amountDueCents', () => {
  const order = { totalCents: 20000, receivedCents: 12000 };
  it('is the total, what arrived when closed short, or 0 if cancelled', () => {
    expect(
      amountDueCents({
        ...order,
        status: 'confirmed',
        closedWithPending: false,
      }),
    ).toBe(20000);
    expect(
      amountDueCents({ ...order, status: 'received', closedWithPending: true }),
    ).toBe(12000);
    expect(
      amountDueCents({
        ...order,
        status: 'cancelled',
        closedWithPending: false,
      }),
    ).toBe(0);
  });
});
