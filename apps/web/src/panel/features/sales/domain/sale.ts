import type { PaymentMethodType } from '@/panel/features/payment-methods/domain/payment-method';

// Sales of the POS (docs/modulos/ventas.md). The panel reads them, prints
// receipts and voids them; selling and returns happen in the POS.

export type SaleStatus = 'completed' | 'cancelled' | 'partially_returned' | 'returned';

export const SALE_STATUSES: readonly SaleStatus[] = ['completed', 'partially_returned', 'returned', 'cancelled'];

export interface SaleLine {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  sku: string | null;
  quantity: number;
  unitPrice: number;
  /** VEN-R3: this line's share of the global discount. */
  discountShare: number;
  /** quantity × unitPrice − discountShare. */
  total: number;
  returnedQuantity: number;
  /** Cost of one unit when it was sold, for the margin (REP-R3); only with product.view_cost. */
  unitCost?: number | null;
}

export interface SalePayment {
  id: string;
  paymentMethodId: string;
  /** Copied from the method at the time of the sale (PAG-R4). */
  name: string;
  type: PaymentMethodType;
  isCash: boolean;
  amount: number;
  /** Cash handed over; the change is tendered − amount (VEN-R4). */
  tendered: number | null;
  reference: string | null;
}

export interface SaleReturn {
  id: string;
  saleId: string;
  saleNumber: string;
  createdAt: string;
  userName: string;
  reason: string;
  refundMethodName: string;
  refundAmount: number;
  lines: { saleLineId: string; productName: string; variantLabel: string; quantity: number; amount: number; restock: boolean }[];
}

export interface Sale {
  id: string;
  /** Per branch: `#0019`. */
  number: string;
  branchId: string;
  cashRegisterId: string;
  cashRegisterName: string;
  cashSessionId: string;
  /** VEN-R8: a sale can be voided only while its session is open. */
  cashSessionOpen: boolean;
  soldAt: string;
  cashierName: string;
  /** Null for an anonymous sale; the name and phone stay even if the customer is deleted (CLI-R3). */
  customerId: string | null;
  customerName: string | null;
  customerPhone: string | null;
  note: string | null;
  status: SaleStatus;
  subtotal: number;
  discount: number;
  total: number;
  /** Money given back by returns. */
  refunded: number;
  lines: SaleLine[];
  payments: SalePayment[];
  returns: SaleReturn[];
  cancelledAt: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  /** Online order the sale came from (N7). */
  orderNumber: string | null;
}

/** Row of the sales history. */
export interface SaleListItem {
  id: string;
  number: string;
  soldAt: string;
  cashRegisterName: string;
  cashierName: string;
  customerName: string | null;
  status: SaleStatus;
  total: number;
  refunded: number;
  units: number;
  methods: { name: string; type: PaymentMethodType }[];
}

export interface SaleQuery {
  /** `YYYY-MM-DD` in Bolivia, both inclusive (the API's `to` is exclusive: the client adds a day). */
  from?: string;
  to?: string;
  paymentMethodId?: string;
  status?: SaleStatus;
  cashRegisterId?: string;
  /** `19` or `#0019`. */
  number?: string;
  cursor?: string;
  limit: number;
}

export interface SaleTotals {
  count: number;
  /** Sum of the totals of the sales that were not voided. */
  total: number;
  refunded: number;
  net: number;
}

export interface SalesPage {
  items: SaleListItem[];
  nextCursor: string | null;
  /** Of every sale that matches the filters, not only this page (proposed BN16). */
  totals: SaleTotals;
}

export interface PeriodSummary {
  count: number;
  net: number;
  average: number;
}

export interface SalesSummary {
  current: PeriodSummary;
  previous: PeriodSummary;
}

/** `GET /v1/sales/{id}/receipt`: everything the printed receipt shows. */
export interface SaleReceipt {
  business: { name: string; taxId: string | null; logoUrl: string | null };
  branch: { name: string; address: string | null; city: string; phone: string | null; whatsapp: string | null };
  sale: Sale;
}

export interface ReturnQuery {
  from?: string;
  to?: string;
  cursor?: string;
  limit: number;
}

export interface SalesRepository {
  /** Sales of the branch the client carries; `sale.view_own` sees only its own (server rule). */
  list(query: SaleQuery): Promise<SalesPage>;
  get(id: string): Promise<Sale>;
  /** VEN-R8: whole sale, with a reason. */
  cancel(id: string, reason: string, idempotencyKey: string): Promise<Sale>;
  summary(range: { from: string; to: string; previousFrom: string; previousTo: string }): Promise<SalesSummary>;
  receipt(id: string): Promise<SaleReceipt>;
  listReturns(query: ReturnQuery): Promise<{ items: SaleReturn[]; nextCursor: string | null }>;
}

const cents = (amount: number) => Math.round(amount * 100);
const fromCents = (amount: number) => amount / 100;

/**
 * VEN-R3: spreads a global discount over the lines in cents with the largest
 * remainder method, like the app's `Sale.refundFor`: Bs 10 over 100 and 50 →
 * 6,67 and 3,33.
 */
export function prorateDiscount(lineSubtotals: readonly number[], discount: number): number[] {
  const subtotal = lineSubtotals.reduce((sum, value) => sum + cents(value), 0);
  const target = cents(discount);
  if (subtotal === 0 || target === 0) return lineSubtotals.map(() => 0);
  const exact = lineSubtotals.map((value) => (cents(value) * target) / subtotal);
  const shares = exact.map(Math.floor);
  let left = target - shares.reduce((sum, value) => sum + value, 0);
  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const { index } of byRemainder) {
    if (left <= 0) break;
    shares[index]! += 1;
    left -= 1;
  }
  return shares.map(fromCents);
}

/** Money the business kept from a sale: nothing if voided, the total minus refunds otherwise. */
export function netOf(sale: Pick<Sale, 'status' | 'total' | 'refunded'>): number {
  return sale.status === 'cancelled' ? 0 : fromCents(cents(sale.total) - cents(sale.refunded));
}

export function changeOf(payment: Pick<SalePayment, 'amount' | 'tendered'>): number {
  return payment.tendered === null ? 0 : Math.max(0, fromCents(cents(payment.tendered) - cents(payment.amount)));
}

export type CancelBlocker = 'saleAlreadyCancelled' | 'saleHasReturns' | 'saleCancelWindowClosed';

/** VEN-R8, checked in the panel before asking; the server checks again. */
export function cancelBlocker(sale: Pick<Sale, 'status' | 'returns' | 'cashSessionOpen'>): CancelBlocker | null {
  if (sale.status === 'cancelled') return 'saleAlreadyCancelled';
  if (sale.returns.length > 0) return 'saleHasReturns';
  if (!sale.cashSessionOpen) return 'saleCancelWindowClosed';
  return null;
}

export function totalsOf(sales: readonly Pick<Sale, 'status' | 'total' | 'refunded'>[]): SaleTotals {
  const live = sales.filter((sale) => sale.status !== 'cancelled');
  const total = live.reduce((sum, sale) => sum + cents(sale.total), 0);
  const refunded = live.reduce((sum, sale) => sum + cents(sale.refunded), 0);
  return { count: sales.length, total: fromCents(total), refunded: fromCents(refunded), net: fromCents(total - refunded) };
}

export function summaryOf(sales: readonly Pick<Sale, 'status' | 'total' | 'refunded'>[]): PeriodSummary {
  const live = sales.filter((sale) => sale.status !== 'cancelled');
  const net = live.reduce((sum, sale) => sum + cents(netOf(sale)), 0);
  return { count: live.length, net: fromCents(net), average: live.length ? Math.round(net / live.length) / 100 : 0 };
}

/** Change against the previous period, −1…∞; null when there was nothing before. */
export function growth(current: number, previous: number): number | null {
  return previous > 0 ? (current - previous) / previous : null;
}

/** `19`, `0019` or `#0019` → `#0019`; null if it is not a number. */
export function normalizeSaleNumber(text: string): string | null {
  const digits = text.trim().replace(/^#/, '');
  return /^\d{1,8}$/.test(digits) ? `#${digits.padStart(4, '0')}` : null;
}
