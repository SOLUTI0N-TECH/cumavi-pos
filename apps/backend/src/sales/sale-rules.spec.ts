import { AppError } from '../common/errors/app-error';
import {
  computeTotals,
  deriveStatus,
  PaymentInput,
  refundAmount,
  validatePayments,
} from './sale-rules';

const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as AppError).code;
  }
};

const cash = (
  amount: number,
  tendered: number | null = null,
): PaymentInput => ({
  amount,
  tendered,
  reference: null,
  isCash: true,
  requiresReference: false,
});
const qr = (
  amount: number,
  extra: Partial<PaymentInput> = {},
): PaymentInput => ({
  amount,
  tendered: null,
  reference: null,
  isCash: false,
  requiresReference: false,
  ...extra,
});

describe('sale rules', () => {
  describe('computeTotals', () => {
    it('prorates the discount like the doc examples', () => {
      const even = computeTotals(
        [
          { unitPrice: 8900, quantity: 1 },
          { unitPrice: 8900, quantity: 1 },
        ],
        1000,
      );
      expect(even.lines.map((l) => l.discount)).toEqual([500, 500]);
      expect(even.total).toBe(16800);

      const uneven = computeTotals(
        [
          { unitPrice: 10000, quantity: 1 },
          { unitPrice: 5000, quantity: 1 },
        ],
        1000,
      );
      expect(uneven.lines.map((l) => l.discount)).toEqual([667, 333]);
      expect(uneven.lines.map((l) => l.total)).toEqual([9333, 4667]);
    });

    it('always adds up to the discount exactly', () => {
      const totals = computeTotals(
        [
          { unitPrice: 333, quantity: 1 },
          { unitPrice: 333, quantity: 1 },
          { unitPrice: 334, quantity: 1 },
        ],
        100,
      );
      expect(totals.lines.reduce((s, l) => s + l.discount, 0)).toBe(100);
      expect(totals.lines.reduce((s, l) => s + l.total, 0)).toBe(totals.total);
    });

    it('rejects a discount above the subtotal', () => {
      expect(
        codeOf(() => computeTotals([{ unitPrice: 1000, quantity: 1 }], 1001)),
      ).toBe('invalidDiscount');
      expect(
        codeOf(() => computeTotals([{ unitPrice: 1000, quantity: 1 }], -1)),
      ).toBe('invalidDiscount');
    });
  });

  describe('validatePayments', () => {
    it('accepts a split payment with change in cash', () => {
      const result = validatePayments(16800, [cash(10000, 20000), qr(6800)]);
      expect(result.change).toBe(10000);
      expect(result.received).toBe(26800);
      expect(result.payments[0]).toEqual({
        amount: 10000,
        tendered: 20000,
        change: 10000,
      });
    });

    it('requires payments to add up to the total', () => {
      expect(codeOf(() => validatePayments(16800, [cash(10000)]))).toBe(
        'paymentsMismatch',
      );
      expect(codeOf(() => validatePayments(100, []))).toBe('paymentsMismatch');
      expect(validatePayments(0, []).payments).toEqual([]);
    });

    it('only gives change in cash', () => {
      expect(
        codeOf(() => validatePayments(5000, [qr(5000, { tendered: 6000 })])),
      ).toBe('changeOnNonCash');
      expect(
        validatePayments(5000, [qr(5000, { tendered: 5000 })]).payments[0]
          .tendered,
      ).toBeNull();
    });

    it('rejects less received than the amount', () => {
      expect(codeOf(() => validatePayments(5000, [cash(5000, 4000)]))).toBe(
        'insufficientPayment',
      );
    });

    it('requires a reference when the method asks for it', () => {
      expect(
        codeOf(() =>
          validatePayments(5000, [qr(5000, { requiresReference: true })]),
        ),
      ).toBe('paymentReferenceRequired');
      expect(
        validatePayments(5000, [
          qr(5000, { requiresReference: true, reference: 'QR-1' }),
        ]).payments,
      ).toHaveLength(1);
    });
  });

  describe('refundAmount', () => {
    const line = { total: 1000, quantity: 3, returnedQuantity: 0, refunded: 0 };

    it('refunds proportionally and the last units get the rest', () => {
      const first = refundAmount(line, 1);
      expect(first).toBe(333);
      const second = refundAmount(
        { ...line, returnedQuantity: 1, refunded: first },
        1,
      );
      expect(second).toBe(333);
      const last = refundAmount(
        { ...line, returnedQuantity: 2, refunded: first + second },
        1,
      );
      expect(first + second + last).toBe(1000);
    });

    it('refunds everything left when returning all remaining units', () => {
      expect(refundAmount(line, 3)).toBe(1000);
    });

    it('rejects returning more than what is left', () => {
      expect(
        codeOf(() =>
          refundAmount({ ...line, returnedQuantity: 3, refunded: 1000 }, 1),
        ),
      ).toBe('returnQuantityExceeded');
    });
  });

  it('derives the status from returned units', () => {
    expect(deriveStatus([{ quantity: 2, returnedQuantity: 0 }])).toBe(
      'completed',
    );
    expect(deriveStatus([{ quantity: 2, returnedQuantity: 1 }])).toBe(
      'partially_returned',
    );
    expect(
      deriveStatus([
        { quantity: 2, returnedQuantity: 2 },
        { quantity: 1, returnedQuantity: 1 },
      ]),
    ).toBe('returned');
  });
});
