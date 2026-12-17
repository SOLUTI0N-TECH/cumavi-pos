import type { Page } from '@cumavi-pos/api-client';

import type { CostUpdateMode } from '@/panel/features/settings/domain/business-profile';
import type { Supplier, SupplierInput, SupplierPatch } from './supplier';

// Purchase orders (docs/modulos/compras.md): ask the supplier for goods,
// receive them in parts, pay in installments. Amounts are Bs with two
// decimals; every sum is done in cents so totals never drift (COM-R2).

export type PurchaseStatus = 'draft' | 'confirmed' | 'partially_received' | 'received' | 'cancelled';

export const PURCHASE_STATUSES: readonly PurchaseStatus[] = [
  'draft',
  'confirmed',
  'partially_received',
  'received',
  'cancelled',
];

export type PurchasePaymentStatus = 'unpaid' | 'partial' | 'paid';

export const PURCHASE_PAYMENT_STATUSES: readonly PurchasePaymentStatus[] = ['unpaid', 'partial', 'paid'];

export interface PurchaseLine {
  id: string;
  variantId: string;
  productId: string;
  /** Names copied when the line was added. */
  productName: string;
  variantLabel: string;
  sku: string | null;
  quantity: number;
  unitCost: number;
  /** Bs off the whole line. */
  discount: number;
  quantityReceived: number;
}

export interface PurchaseReceipt {
  id: string;
  lines: { orderLineId: string; quantity: number }[];
  note: string | null;
  userName: string;
  createdAt: string;
}

export interface PurchasePayment {
  id: string;
  paymentMethodId: string;
  /** Copied from the method when the payment was made. */
  methodName: string;
  amount: number;
  reference: string | null;
  /** COM-R8: paid with cash from an open register. */
  cashSessionId: string | null;
  cashRegisterName: string | null;
  userName: string;
  createdAt: string;
}

export interface PurchaseOrder {
  id: string;
  /** `OC-0001`. */
  number: string;
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  /** Destination branch: the goods go into its stock. */
  branchId: string;
  lines: PurchaseLine[];
  subtotal: number;
  /** Global discount, Bs. */
  discount: number;
  tax: number;
  total: number;
  paid: number;
  /** `YYYY-MM-DD`: when the goods should arrive. */
  expectedDate: string | null;
  /** `YYYY-MM-DD`: when the balance must be paid. */
  dueDate: string | null;
  note: string | null;
  /** COM-R6: closed by cancelling with units still pending. */
  closedWithPending: boolean;
  cancelReason: string | null;
  createdBy: string;
  createdAt: string;
  confirmedAt: string | null;
  confirmedBy: string | null;
  /** When it was received in full, closed with pending units or cancelled. */
  closedAt: string | null;
  closedBy: string | null;
  receipts: PurchaseReceipt[];
  payments: PurchasePayment[];
}

/** Row of the orders list. */
export interface PurchaseOrderSummary {
  id: string;
  number: string;
  status: PurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  supplierId: string;
  supplierName: string;
  branchId: string;
  total: number;
  paid: number;
  units: number;
  unitsReceived: number;
  expectedDate: string | null;
  dueDate: string | null;
  createdAt: string;
}

export interface PurchaseQuery {
  /** Order number, or part of it. */
  q?: string;
  status?: PurchaseStatus;
  paymentStatus?: PurchasePaymentStatus;
  supplierId?: string;
  branchId?: string;
  /** `YYYY-MM-DD` of creation in Bolivia, inclusive. */
  from?: string;
  to?: string;
  page: number;
  limit: number;
}

/** Body of `POST /v1/purchase-orders` and `PUT /v1/purchase-orders/{id}` (drafts only). */
export interface PurchaseOrderInput {
  supplierId: string;
  branchId: string;
  expectedDate: string | null;
  dueDate: string | null;
  note: string | null;
  discount: number;
  tax: number;
  lines: { id: string; productId: string; variantId: string; quantity: number; unitCost: number; discount: number }[];
}

export interface ReceiptInput {
  /** Client id: a retried receipt never adds stock twice. */
  id: string;
  lines: { orderLineId: string; quantity: number }[];
  note?: string;
}

export interface PaymentInput {
  id: string;
  paymentMethodId: string;
  amount: number;
  reference?: string;
  /** Only with a cash method: the open session the money comes out of. */
  fromCashSessionId?: string;
}

export interface PayableOrder {
  id: string;
  number: string;
  branchId: string;
  total: number;
  paid: number;
  due: number;
  dueDate: string | null;
}

/** `GET /v1/payables`: what is owed to one supplier. */
export interface Payable {
  supplierId: string;
  supplierName: string;
  supplierPhone: string | null;
  due: number;
  /** Part of `due` whose date already passed. */
  overdue: number;
  /** Earliest due date of the open orders. */
  nextDueDate: string | null;
  orders: PayableOrder[];
}

export interface PurchasesRepository {
  listSuppliers(includeInactive: boolean): Promise<Supplier[]>;
  /** The id comes from the client: retrying never creates the supplier twice. */
  createSupplier(id: string, input: SupplierInput): Promise<Supplier>;
  updateSupplier(id: string, patch: SupplierPatch): Promise<Supplier>;
  listOrders(query: PurchaseQuery): Promise<Page<PurchaseOrderSummary>>;
  getOrder(id: string): Promise<PurchaseOrder>;
  createOrder(input: PurchaseOrderInput, idempotencyKey: string): Promise<PurchaseOrder>;
  /** COM-R1: drafts only. */
  updateOrder(id: string, input: PurchaseOrderInput): Promise<PurchaseOrder>;
  confirmOrder(id: string): Promise<PurchaseOrder>;
  /** In the destination branch (purchase.receive there). */
  receive(id: string, input: ReceiptInput): Promise<PurchaseOrder>;
  /** COM-R6: cancels, or closes with pending units when part was received. */
  cancel(id: string, reason: string): Promise<PurchaseOrder>;
  pay(id: string, input: PaymentInput): Promise<PurchaseOrder>;
  listPayables(): Promise<Payable[]>;
}

const cents = (amount: number) => Math.round(amount * 100);
const fromCents = (value: number) => value / 100;

/** Bs of a line before the global discount: quantity × cost − line discount. */
export function lineNet(line: Pick<PurchaseLine, 'quantity' | 'unitCost' | 'discount'>): number {
  return fromCents(line.quantity * cents(line.unitCost) - cents(line.discount));
}

/** COM-R2: Σ (quantity × cost − line discount) − global discount + tax. */
export function orderTotals(order: {
  lines: readonly Pick<PurchaseLine, 'quantity' | 'unitCost' | 'discount'>[];
  discount: number;
  tax: number;
}): { subtotal: number; discount: number; tax: number; total: number } {
  const subtotal = order.lines.reduce((sum, line) => sum + cents(lineNet(line)), 0);
  return {
    subtotal: fromCents(subtotal),
    discount: order.discount,
    tax: order.tax,
    total: fromCents(subtotal - cents(order.discount) + cents(order.tax)),
  };
}

export function balanceOf(order: Pick<PurchaseOrder, 'total' | 'paid'>): number {
  return fromCents(cents(order.total) - cents(order.paid));
}

/** COM-R7, recomputed on every payment. */
export function paymentStatusOf(total: number, paid: number): PurchasePaymentStatus {
  if (cents(paid) <= 0) return 'unpaid';
  return cents(paid) >= cents(total) ? 'paid' : 'partial';
}

export function pendingOf(line: Pick<PurchaseLine, 'quantity' | 'quantityReceived'>): number {
  return Math.max(0, line.quantity - line.quantityReceived);
}

export function unitsOf(lines: readonly Pick<PurchaseLine, 'quantity' | 'quantityReceived'>[]): {
  ordered: number;
  received: number;
  pending: number;
} {
  return lines.reduce(
    (total, line) => ({
      ordered: total.ordered + line.quantity,
      received: total.received + line.quantityReceived,
      pending: total.pending + pendingOf(line),
    }),
    { ordered: 0, received: 0, pending: 0 },
  );
}

/** COM-R6: after a receipt, everything received closes the order. */
export function statusAfterReceipt(lines: readonly Pick<PurchaseLine, 'quantity' | 'quantityReceived'>[]): PurchaseStatus {
  const { received, pending } = unitsOf(lines);
  if (pending === 0) return 'received';
  return received > 0 ? 'partially_received' : 'confirmed';
}

/**
 * COM-R4: cost of one unit of each line with its discount and its share of the
 * global discount. Tax is not part of the cost (proposal in compras.md §16).
 */
export function effectiveUnitCosts(
  order: Pick<PurchaseOrder, 'lines' | 'discount'>,
): Map<string, number> {
  const subtotal = order.lines.reduce((sum, line) => sum + cents(lineNet(line)), 0);
  return new Map(
    order.lines.map((line) => {
      const net = cents(lineNet(line));
      const share = subtotal > 0 ? (cents(order.discount) * net) / subtotal : 0;
      return [line.id, line.quantity > 0 ? Math.round((net - share) / line.quantity) / 100 : 0];
    }),
  );
}

/** COM-R5: the variant's cost after receiving `quantity` units at `unitCost`. */
export function nextCost(
  mode: CostUpdateMode,
  current: { cost: number | null; stock: number },
  incoming: { unitCost: number; quantity: number },
): number | null {
  if (mode === 'manual') return current.cost;
  if (mode === 'last' || current.cost === null || current.stock <= 0) return incoming.unitCost;
  const units = current.stock + incoming.quantity;
  return Math.round((current.stock * cents(current.cost) + incoming.quantity * cents(incoming.unitCost)) / units) / 100;
}

/**
 * Value of what was received so far: the share of the total that matches the
 * units that arrived. Closing with pending units makes this the new total.
 */
export function receivedTotal(order: Pick<PurchaseOrder, 'lines' | 'discount' | 'tax' | 'total'>): number {
  const subtotal = order.lines.reduce((sum, line) => sum + cents(lineNet(line)), 0);
  if (subtotal === 0) return 0;
  const received = order.lines.reduce(
    (sum, line) => sum + (line.quantity > 0 ? (cents(lineNet(line)) * line.quantityReceived) / line.quantity : 0),
    0,
  );
  return Math.round((cents(order.total) * received) / subtotal) / 100;
}

/** What can be done with an order in its status; permissions are checked apart. */
export function orderActions(order: Pick<PurchaseOrder, 'status' | 'total' | 'paid'>): {
  edit: boolean;
  confirm: boolean;
  receive: boolean;
  cancel: boolean;
  pay: boolean;
} {
  const open = order.status === 'confirmed' || order.status === 'partially_received';
  return {
    edit: order.status === 'draft',
    confirm: order.status === 'draft',
    receive: open,
    cancel: order.status === 'draft' || open,
    // COM-R7: payments from the confirmation on, while something is owed.
    pay: (open || order.status === 'received') && cents(balanceOf(order)) > 0,
  };
}

/** COM-R6: what cancelling does: a plain cancel, or closing with the pending units. */
export function cancelOutcome(order: Pick<PurchaseOrder, 'lines'>): 'cancel' | 'close' {
  return unitsOf(order.lines).received > 0 ? 'close' : 'cancel';
}

/**
 * Proposed `paidMoreThanReceived`: cancelling or closing an order is blocked
 * when the payments exceed what arrived (the supplier would owe money back).
 */
export function cancelProblem(order: Pick<PurchaseOrder, 'lines' | 'discount' | 'tax' | 'total' | 'paid'>): 'paidMoreThanReceived' | null {
  return cents(order.paid) > cents(receivedTotal(order)) ? 'paidMoreThanReceived' : null;
}

/** Balance with a due date that already passed (`today` is `YYYY-MM-DD` in Bolivia). */
export function isOverdue(order: Pick<PurchaseOrder, 'dueDate' | 'total' | 'paid'>, today: string): boolean {
  return Boolean(order.dueDate && order.dueDate < today && cents(balanceOf(order)) > 0);
}

/** Days until the due date; negative when overdue. */
export function daysUntil(date: string, today: string): number {
  return Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
}

/** Orders that count as debt: confirmed or later, not cancelled, with a balance. */
export function owes(order: Pick<PurchaseOrder, 'status' | 'total' | 'paid'>): boolean {
  return order.status !== 'draft' && order.status !== 'cancelled' && cents(balanceOf(order)) > 0;
}

/** `/v1/payables`: open balances grouped by supplier, the most urgent first. */
export function payablesOf(
  orders: readonly (Pick<PurchaseOrder, 'id' | 'number' | 'status' | 'branchId' | 'total' | 'paid' | 'dueDate' | 'supplierId' | 'supplierName'> & {
    supplierPhone?: string | null;
  })[],
  today: string,
): Payable[] {
  const bySupplier = new Map<string, Payable>();
  for (const order of orders.filter(owes)) {
    const payable = bySupplier.get(order.supplierId) ?? {
      supplierId: order.supplierId,
      supplierName: order.supplierName,
      supplierPhone: order.supplierPhone ?? null,
      due: 0,
      overdue: 0,
      nextDueDate: null,
      orders: [],
    };
    const due = balanceOf(order);
    payable.orders.push({
      id: order.id,
      number: order.number,
      branchId: order.branchId,
      total: order.total,
      paid: order.paid,
      due,
      dueDate: order.dueDate,
    });
    payable.due = fromCents(cents(payable.due) + cents(due));
    if (isOverdue(order, today)) payable.overdue = fromCents(cents(payable.overdue) + cents(due));
    if (order.dueDate && (!payable.nextDueDate || order.dueDate < payable.nextDueDate)) payable.nextDueDate = order.dueDate;
    bySupplier.set(order.supplierId, payable);
  }
  const byDate = (a: string | null, b: string | null) => (a ?? '9999-12-31').localeCompare(b ?? '9999-12-31');
  return [...bySupplier.values()]
    .map((payable) => ({ ...payable, orders: payable.orders.sort((a, b) => byDate(a.dueDate, b.dueDate)) }))
    .sort((a, b) => byDate(a.nextDueDate, b.nextDueDate) || b.due - a.due);
}

export function summaryOf(order: PurchaseOrder): PurchaseOrderSummary {
  const units = unitsOf(order.lines);
  return {
    id: order.id,
    number: order.number,
    status: order.status,
    paymentStatus: order.paymentStatus,
    supplierId: order.supplierId,
    supplierName: order.supplierName,
    branchId: order.branchId,
    total: order.total,
    paid: order.paid,
    units: units.ordered,
    unitsReceived: units.received,
    expectedDate: order.expectedDate,
    dueDate: order.dueDate,
    createdAt: order.createdAt,
  };
}
