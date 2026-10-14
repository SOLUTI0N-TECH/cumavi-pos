import { conflict, unprocessable } from '../common/errors/app-error';
import { centsToNumber, prorate, sumCents } from '../common/money/money';
import type { SaleStatus } from './entities/sale.entity';

/**
 * Reglas puras de la venta, todo en centavos. Totales, prorrateo, pagos y
 * reembolsos se calculan solo aquí (cotización, venta y devolución usan la
 * misma fórmula).
 */

export interface LineAmounts {
  subtotal: number;
  /** Parte del descuento global. */
  discount: number;
  total: number;
}

export interface SaleTotals {
  subtotal: number;
  discount: number;
  total: number;
  lines: LineAmounts[];
}

/**
 * Subtotal, descuento global prorrateado por línea con el mayor residuo
 * (VEN-R3: Σ descuentos de línea = descuento) y total.
 */
export function computeTotals(
  lines: Array<{ unitPrice: number; quantity: number }>,
  discount: number,
): SaleTotals {
  const subtotals = lines.map((line) => line.unitPrice * line.quantity);
  const subtotal = sumCents(subtotals);
  if (!Number.isInteger(discount) || discount < 0 || discount > subtotal) {
    throw unprocessable(
      'invalidDiscount',
      'Discount must be between 0 and the subtotal',
      { subtotal: centsToNumber(subtotal) },
    );
  }
  const shares = prorate(discount, subtotals);
  return {
    subtotal,
    discount,
    total: subtotal - discount,
    lines: subtotals.map((lineSubtotal, i) => ({
      subtotal: lineSubtotal,
      discount: shares[i],
      total: lineSubtotal - shares[i],
    })),
  };
}

export interface PaymentInput {
  amount: number;
  tendered: number | null;
  reference: string | null;
  isCash: boolean;
  requiresReference: boolean;
}

export interface CheckedPayment {
  amount: number;
  /** Solo efectivo; null en los demás. */
  tendered: number | null;
  change: number | null;
}

/**
 * VEN-R4: Σ montos = total; cada monto > 0; `tendered` ≥ monto y con cambio
 * solo en efectivo; referencia si el método la pide (PAG-R5).
 */
export function validatePayments(
  total: number,
  payments: PaymentInput[],
): { payments: CheckedPayment[]; received: number; change: number } {
  const checked = payments.map((payment, index): CheckedPayment => {
    if (!Number.isInteger(payment.amount) || payment.amount <= 0) {
      throw unprocessable('validationFailed', 'Payment amount must be > 0', {
        index,
      });
    }
    if (payment.requiresReference && !payment.reference?.trim()) {
      throw unprocessable(
        'paymentReferenceRequired',
        'This payment method needs a reference',
        { index },
      );
    }
    if (payment.tendered === null) {
      return { amount: payment.amount, tendered: null, change: null };
    }
    if (payment.tendered < payment.amount) {
      throw unprocessable(
        'insufficientPayment',
        'Amount received is less than the amount to pay',
        { index },
      );
    }
    if (!payment.isCash) {
      if (payment.tendered > payment.amount) {
        throw unprocessable(
          'changeOnNonCash',
          'Only cash payments can give change',
          { index },
        );
      }
      return { amount: payment.amount, tendered: null, change: null };
    }
    return {
      amount: payment.amount,
      tendered: payment.tendered,
      change: payment.tendered - payment.amount,
    };
  });

  const paid = sumCents(checked.map((p) => p.amount));
  if (paid !== total) {
    throw unprocessable(
      'paymentsMismatch',
      'Payments must add up to the sale total',
      { total: centsToNumber(total), paid: centsToNumber(paid) },
    );
  }
  return {
    payments: checked,
    received: sumCents(checked.map((p) => p.tendered ?? p.amount)),
    change: sumCents(checked.map((p) => p.change ?? 0)),
  };
}

/**
 * Monto a devolver por `quantity` unidades de una línea (VEN-R10):
 * proporcional a su total con descuento; las últimas unidades devuelven
 * exactamente lo que queda, así la suma de devoluciones = total de la línea.
 */
export function refundAmount(
  line: {
    total: number;
    quantity: number;
    returnedQuantity: number;
    refunded: number;
  },
  quantity: number,
): number {
  const remainingUnits = line.quantity - line.returnedQuantity;
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw unprocessable('emptyReturn', 'Return quantity must be above 0');
  }
  if (quantity > remainingUnits) {
    throw conflict(
      'returnQuantityExceeded',
      'Cannot return more than what is left on the line',
      { returnable: remainingUnits },
    );
  }
  const left = line.total - line.refunded;
  if (quantity === remainingUnits) return left;
  return Math.min(Math.round((line.total * quantity) / line.quantity), left);
}

/** VEN-R11: estado guardado según lo devuelto. */
export function deriveStatus(
  lines: Array<{ quantity: number; returnedQuantity: number }>,
): Exclude<SaleStatus, 'cancelled'> {
  const sold = sumCents(lines.map((l) => l.quantity));
  const returned = sumCents(lines.map((l) => l.returnedQuantity));
  if (returned === 0) return 'completed';
  return returned >= sold ? 'returned' : 'partially_returned';
}
