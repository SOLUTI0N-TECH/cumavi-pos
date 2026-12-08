import { formatDocumentNumber } from '../common/sequences/document-sequence.service';
import { centsToNumber, sumCents, toCents } from '../common/money/money';
import { nationalNumber } from '../common/text/text';
import {
  type ApiPaymentMethodType,
  toApiPaymentMethodType,
} from '../payments/payment-method.constants';
import type { SaleLine } from './entities/sale-line.entity';
import type { SalePayment } from './entities/sale-payment.entity';
import type { SaleReturn } from './entities/sale-return.entity';
import type { Sale, SaleStatus } from './entities/sale.entity';

export const API_SALE_STATUSES = [
  'completed',
  'cancelled',
  'partiallyReturned',
  'returned',
] as const;
export type ApiSaleStatus = (typeof API_SALE_STATUSES)[number];

export const toApiSaleStatus = (status: SaleStatus): ApiSaleStatus =>
  status === 'partially_returned' ? 'partiallyReturned' : status;

export const toDbSaleStatus = (status: ApiSaleStatus): SaleStatus =>
  status === 'partiallyReturned' ? 'partially_returned' : status;

const bs = (value: string) => centsToNumber(toCents(value));

export interface MethodRefDto {
  id: string;
  name: string;
  type: ApiPaymentMethodType;
  isCash: boolean;
}

export interface SaleLineDto {
  id: string;
  position: number;
  productId: string;
  /** Null en productos simples. */
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  unitPrice: number;
  quantity: number;
  lineSubtotal: number;
  discountAmount: number;
  lineTotal: number;
  /** Solo con `product.view_cost`. */
  unitCost?: number;
  returnedQuantity: number;
  returnableQuantity: number;
}

export interface SalePaymentDto {
  id: string;
  method: MethodRefDto;
  amount: number;
  tendered: number | null;
  change: number | null;
  reference: string | null;
}

export interface SaleReturnDto {
  id: string;
  number: number;
  displayNumber: string;
  saleId: string;
  cashSessionId: string;
  refundMethod: MethodRefDto;
  amount: number;
  units: number;
  reason: string;
  user: { id: string; name: string };
  createdAt: string;
  lines: Array<{
    saleLineId: string;
    productId: string;
    variantId: string | null;
    productName: string;
    variantLabel: string | null;
    quantity: number;
    amount: number;
    restock: boolean;
  }>;
}

/** Cliente de la venta para el comprobante (aunque esté borrado, CLI-R3). */
export interface SaleCustomerDto {
  id: string;
  name: string;
  /** Número nacional (8 dígitos). */
  phone: string | null;
  docType: 'ci' | 'nit' | null;
  docNumber: string | null;
  invoiceName: string | null;
}

export interface SaleDto {
  id: string;
  number: number;
  displayNumber: string;
  branchId: string;
  cashRegisterId: string | null;
  cashSessionId: string | null;
  channel: 'pos' | 'onlineOrder';
  status: ApiSaleStatus;
  soldAt: string;
  createdAt: string;
  cashier: { id: string; name: string };
  customerId: string | null;
  /** Con la relación `customer` cargada; null sin cliente. */
  customer: SaleCustomerDto | null;
  orderId: string | null;
  itemCount: number;
  subtotal: number;
  discount: number;
  /** Pedido en línea: costo de envío (no se reembolsa). */
  deliveryFee: number;
  total: number;
  /** Solo con `product.view_cost`. */
  totalCost?: number;
  amountReceived: number;
  change: number;
  refundedTotal: number;
  note: string | null;
  lines: SaleLineDto[];
  payments: SalePaymentDto[];
  cancellation: {
    reason: string;
    cancelledAt: string;
    cancelledBy: { id: string; name: string };
  } | null;
  /** Más antiguas primero. */
  returns: SaleReturnDto[];
}

function toLineDto(line: SaleLine, withCost: boolean): SaleLineDto {
  return {
    id: line.id,
    position: line.position,
    productId: line.product_id,
    variantId: line.variant_label ? line.variant_id : null,
    productName: line.product_name,
    variantLabel: line.variant_label,
    unitPrice: bs(line.unit_price),
    quantity: line.quantity,
    lineSubtotal: bs(line.line_subtotal),
    discountAmount: bs(line.discount_amount),
    lineTotal: bs(line.line_total),
    ...(withCost && { unitCost: bs(line.unit_cost) }),
    returnedQuantity: line.returned_quantity,
    returnableQuantity: line.quantity - line.returned_quantity,
  };
}

function toPaymentDto(payment: SalePayment): SalePaymentDto {
  return {
    id: payment.id,
    method: {
      id: payment.payment_method_id,
      name: payment.method_name,
      type: toApiPaymentMethodType(payment.method_type),
      isCash: payment.is_cash,
    },
    amount: bs(payment.amount),
    tendered: payment.tendered === null ? null : bs(payment.tendered),
    change: payment.change === null ? null : bs(payment.change),
    reference: payment.reference,
  };
}

/** Devolución con `lines` cargadas; `saleLines` da los snapshots. */
export function toSaleReturnDto(
  ret: SaleReturn,
  saleLines: SaleLine[],
): SaleReturnDto {
  const byId = new Map(saleLines.map((line) => [line.id, line]));
  const lines = ret.lines
    .map((line) => ({ line, saleLine: byId.get(line.sale_line_id)! }))
    .sort((a, b) => a.saleLine.position - b.saleLine.position);
  return {
    id: ret.id,
    number: ret.number,
    displayNumber: formatDocumentNumber('sale_return', ret.number),
    saleId: ret.sale_id,
    cashSessionId: ret.cash_session_id,
    refundMethod: {
      id: ret.refund_payment_method_id,
      name: ret.refund_method_name,
      type: toApiPaymentMethodType(ret.refund_method_type),
      isCash: ret.refund_is_cash,
    },
    amount: bs(ret.amount),
    units: sumCents(lines.map(({ line }) => line.quantity)),
    reason: ret.reason,
    user: { id: ret.user_id, name: ret.user_name },
    createdAt: ret.created_at.toISOString(),
    lines: lines.map(({ line, saleLine }) => ({
      saleLineId: saleLine.id,
      productId: saleLine.product_id,
      variantId: saleLine.variant_label ? saleLine.variant_id : null,
      productName: saleLine.product_name,
      variantLabel: saleLine.variant_label,
      quantity: line.quantity,
      amount: bs(line.amount),
      restock: line.restock,
    })),
  };
}

/**
 * Venta con `lines`, `payments`, `returns.lines` y `customer` (con
 * `withDeleted`) cargadas.
 */
export function toSaleDto(sale: Sale, withCost: boolean): SaleDto {
  const lines = [...sale.lines].sort((a, b) => a.position - b.position);
  const returns = [...(sale.returns ?? [])].sort(
    (a, b) => a.created_at.getTime() - b.created_at.getTime(),
  );
  return {
    id: sale.id,
    number: sale.number,
    displayNumber: formatDocumentNumber('sale', sale.number),
    branchId: sale.branch_id,
    cashRegisterId: sale.cash_register_id,
    cashSessionId: sale.cash_session_id,
    channel: sale.channel === 'online_order' ? 'onlineOrder' : 'pos',
    status: toApiSaleStatus(sale.status),
    soldAt: sale.sold_at.toISOString(),
    createdAt: sale.created_at.toISOString(),
    cashier: { id: sale.cashier_user_id, name: sale.cashier_name },
    customerId: sale.customer_id,
    customer: sale.customer
      ? {
          id: sale.customer.id,
          name: sale.customer.name,
          phone: sale.customer.phone_e164
            ? nationalNumber(sale.customer.phone_e164)
            : null,
          docType: sale.customer.doc_type,
          docNumber: sale.customer.doc_number,
          invoiceName: sale.customer.invoice_name,
        }
      : null,
    orderId: sale.order_id,
    itemCount: sumCents(lines.map((line) => line.quantity)),
    subtotal: bs(sale.subtotal),
    discount: bs(sale.discount_amount),
    deliveryFee: bs(sale.delivery_fee),
    total: bs(sale.total),
    ...(withCost && { totalCost: bs(sale.total_cost) }),
    amountReceived: bs(sale.amount_received),
    change: bs(sale.change_amount),
    refundedTotal: centsToNumber(
      sumCents(returns.map((ret) => toCents(ret.amount))),
    ),
    note: sale.note,
    lines: lines.map((line) => toLineDto(line, withCost)),
    payments: [...sale.payments]
      .sort((a, b) => a.position - b.position)
      .map(toPaymentDto),
    cancellation:
      sale.status === 'cancelled' && sale.cancelled_at
        ? {
            reason: sale.cancel_reason ?? '',
            cancelledAt: sale.cancelled_at.toISOString(),
            cancelledBy: {
              id: sale.cancelled_by!,
              name: sale.cancelled_by_name ?? '',
            },
          }
        : null,
    returns: returns.map((ret) => toSaleReturnDto(ret, lines)),
  };
}
