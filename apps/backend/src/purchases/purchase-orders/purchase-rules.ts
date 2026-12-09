import { unprocessable } from '../../common/errors/app-error';
import { prorate, sumCents } from '../../common/money/money';

export interface PurchaseLineAmounts {
  quantity: number;
  unitCostCents: number;
  discountCents: number;
}

export interface PurchaseLineTotals {
  /** cantidad × costo − descuento de línea. */
  lineTotalCents: number;
  /** Su parte del total: con el descuento global y el impuesto prorrateados. */
  allocatedCents: number;
  /** allocated ÷ cantidad, redondeado a centavos. */
  effectiveUnitCostCents: number;
}

export interface PurchaseTotals {
  lines: PurchaseLineTotals[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
}

/**
 * COM-R2: total = Σ (cantidad × costo − descuento de línea) − descuento
 * global + impuesto, en centavos. El descuento global y el impuesto se
 * reparten entre las líneas por mayor residuo, así Σ partes = total.
 */
export function purchaseTotals(
  lines: PurchaseLineAmounts[],
  discountCents: number,
  taxCents: number,
): PurchaseTotals {
  const lineTotals = lines.map((line, index) => {
    if (line.unitCostCents < 0) {
      throw unprocessable('negativeCostPrice', 'Cost cannot be negative', {
        line: index,
      });
    }
    const gross = line.quantity * line.unitCostCents;
    if (line.discountCents < 0 || line.discountCents > gross) {
      throw unprocessable('invalidDiscount', 'Line discount out of range', {
        line: index,
      });
    }
    return gross - line.discountCents;
  });
  const subtotalCents = sumCents(lineTotals);
  if (discountCents < 0 || discountCents > subtotalCents) {
    throw unprocessable('invalidDiscount', 'Discount out of range');
  }
  if (taxCents < 0) {
    throw unprocessable('validationFailed', 'Tax cannot be negative', {
      fields: { taxAmount: ['must be 0 or more'] },
    });
  }
  const discounts = prorate(discountCents, lineTotals);
  const taxes = prorate(taxCents, lineTotals);
  return {
    lines: lines.map((line, index) => {
      const allocatedCents =
        lineTotals[index] - discounts[index] + taxes[index];
      return {
        lineTotalCents: lineTotals[index],
        allocatedCents,
        effectiveUnitCostCents: Math.round(allocatedCents / line.quantity),
      };
    }),
    subtotalCents,
    discountCents,
    taxCents,
    totalCents: subtotalCents - discountCents + taxCents,
  };
}

/**
 * Valor de `received` unidades de una línea, proporcional a su parte del
 * total. Al recibir todo da exactamente `allocatedCents`, así el valor de
 * una orden recibida completa es su total.
 */
export function receivedValueCents(
  allocatedCents: number,
  ordered: number,
  received: number,
): number {
  if (received >= ordered) return allocatedCents;
  return Math.round((allocatedCents * received) / ordered);
}

/** Lo que se debe al proveedor: lo recibido si se cerró con pendientes. */
export function amountDueCents(order: {
  status: string;
  closedWithPending: boolean;
  totalCents: number;
  receivedCents: number;
}): number {
  if (order.status === 'cancelled') return 0;
  if (order.status === 'draft') return order.totalCents;
  return order.closedWithPending ? order.receivedCents : order.totalCents;
}
