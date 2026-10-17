import type { PaymentMethodType } from '@/panel/features/payment-methods/domain/payment-method';

// Online orders of the branch (docs/modulos/ecommerce.md). The store creates
// them; the panel moves them through their states and the POS charges them
// (ECO-R9: "delivered" only comes with the sale).

export type OrderStatus = 'new' | 'confirmed' | 'ready' | 'delivered' | 'cancelled';

/** The board's columns: orders still being attended. */
export const OPEN_STATUSES = ['new', 'confirmed', 'ready'] as const;
export type OpenStatus = (typeof OPEN_STATUSES)[number];

export type Fulfillment = 'pickup' | 'delivery';

export interface OrderLine {
  id: string;
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  sku: string | null;
  imageUrl: string | null;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface OrderStatusChange {
  /** Null for the creation by the customer. */
  from: OrderStatus | null;
  to: OrderStatus;
  at: string;
  /** Member who changed it; null when the customer created it. */
  by: string | null;
  note: string | null;
}

export interface Order {
  id: string;
  /** Per business, from 1001 (ECO-R7). */
  number: number;
  branchId: string;
  status: OrderStatus;
  fulfillment: Fulfillment;
  source: 'web' | 'whatsapp_import';
  customer: { name: string; phone: string; address: string | null; note: string | null };
  /** Customer found or created by phone (ECO-R12). */
  customerId: string | null;
  paymentMethod: { id: string; name: string; type: PaymentMethodType };
  lines: OrderLine[];
  subtotal: number;
  /** Set by the business when confirming a delivery (manual in v1). */
  deliveryFee: number;
  total: number;
  createdAt: string;
  updatedAt: string;
  history: OrderStatusChange[];
  saleId: string | null;
  saleNumber: string | null;
  cancelReason: string | null;
}

/** Card of the board and row of the history. */
export type OrderSummary = Omit<Order, 'lines' | 'history'> & { units: number; firstLines: string[] };

export interface OrderQuery {
  /** `open` = new, confirmed and ready (the board). */
  status?: OrderStatus | 'open';
  customerId?: string;
  /** `YYYY-MM-DD` in Bolivia, inclusive. */
  from?: string;
  to?: string;
  cursor?: string;
  limit: number;
}

export interface OrderEdit {
  /** Lines that stay, with their new quantity; missing lines are removed. */
  lines: { id: string; quantity: number }[];
  deliveryFee: number;
  note?: string;
}

export interface OrdersRepository {
  /** Orders of the branch the client carries. */
  list(query: OrderQuery): Promise<{ items: OrderSummary[]; nextCursor: string | null }>;
  get(id: string): Promise<Order>;
  /** ECO-R8; confirming a delivery can set its fee. */
  setStatus(id: string, to: 'confirmed' | 'ready' | 'cancelled', options?: { note?: string; deliveryFee?: number }): Promise<Order>;
  /** ECO-R10: only new or confirmed orders. */
  update(id: string, edit: OrderEdit): Promise<Order>;
}

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
};

/** ECO-R8. */
export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The next step the panel offers; `ready` waits for the POS to charge it. */
export function nextStatus(status: OrderStatus): 'confirmed' | 'ready' | null {
  if (status === 'new') return 'confirmed';
  if (status === 'confirmed') return 'ready';
  return null;
}

/** ECO-R10. */
export function isEditable(status: OrderStatus): boolean {
  return status === 'new' || status === 'confirmed';
}

const cents = (amount: number) => Math.round(amount * 100);

/** Totals after an edit: removed lines, new quantities and the delivery fee. */
export function applyEdit(order: Pick<Order, 'lines'>, edit: OrderEdit): { lines: OrderLine[]; subtotal: number; total: number } {
  const quantities = new Map(edit.lines.map((line) => [line.id, line.quantity]));
  const lines = order.lines
    .filter((line) => (quantities.get(line.id) ?? 0) > 0)
    .map((line) => {
      const quantity = quantities.get(line.id)!;
      return { ...line, quantity, total: (cents(line.unitPrice) * quantity) / 100 };
    });
  const subtotal = lines.reduce((sum, line) => sum + cents(line.total), 0) / 100;
  return { lines, subtotal, total: (cents(subtotal) + cents(edit.deliveryFee)) / 100 };
}

export type EditProblem = 'emptyOrder' | 'invalidStockQuantity' | 'invalidDeliveryFee';

export function editProblem(edit: OrderEdit): EditProblem | null {
  if (edit.lines.some((line) => !Number.isInteger(line.quantity) || line.quantity < 0)) return 'invalidStockQuantity';
  if (!edit.lines.some((line) => line.quantity > 0)) return 'emptyOrder';
  if (!(edit.deliveryFee >= 0) || edit.deliveryFee > 10000) return 'invalidDeliveryFee';
  return null;
}

/** Minutes an order has been waiting in its current state. */
export function waitingMinutes(order: Pick<Order, 'updatedAt'>, now = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(order.updatedAt).getTime()) / 60000));
}

/** New orders waiting this long are highlighted on the board. */
export const LATE_MINUTES = 15;
