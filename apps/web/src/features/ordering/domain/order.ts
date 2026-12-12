import type { Fulfillment, PaymentMethod } from '@/features/catalog/domain/entities';

/** What the customer fills in at checkout. No account is needed. */
export interface CustomerDetails {
  name: string;
  /** National mobile number, 8 digits. */
  phone: string;
  fulfillment: Fulfillment;
  /** Required for delivery. */
  address: string;
  note: string;
  /** Type of the chosen method (labels and the WhatsApp message). */
  paymentMethod: PaymentMethod;
  /** Server id of the method (the mock uses the type). */
  paymentMethodId: string;
  /** Branch to pick up from (pickup only). */
  branchId?: string;
}

/**
 * Snapshot of an ordered line: names and prices are copied so the order
 * never changes if the catalog does.
 */
export interface OrderLine {
  productId: string;
  productName: string;
  variantId?: string;
  variantLabel?: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  /**
   * Generated here (UUID), so a retried order is never stored twice: the
   * backend and the POS import use it as the order id.
   */
  id: string;
  /** Per store: 1001, 1002… */
  number: number;
  storeSlug: string;
  createdAt: string;
  customer: CustomerDetails;
  lines: OrderLine[];
  total: number;
  /** With the backend: token of the status page (`/pedido/confirmado?t=`). */
  publicToken?: string;
  /** With the backend: new, confirmed, ready, delivered or cancelled. */
  status?: OrderStatus;
}

export type OrderStatus = 'new' | 'confirmed' | 'ready' | 'delivered' | 'cancelled';

export function orderUnits(order: Order): number {
  return order.lines.reduce((total, line) => total + line.quantity, 0);
}
