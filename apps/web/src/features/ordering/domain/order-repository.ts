import type { CustomerDetails, Order, OrderLine } from './order';

export interface NewOrder {
  storeSlug: string;
  customer: CustomerDetails;
  lines: OrderLine[];
}

/** How the confirmation page finds an order: its token (API) or number. */
export interface OrderRef {
  storeSlug: string;
  number?: number;
  token?: string;
}

/** Why the store refused an order; the checkout explains it. */
export type OrderRejection =
  | 'priceChanged'
  | 'insufficientStock'
  | 'storeClosed'
  | 'unavailable'
  | 'tooManyOrders';

export class OrderRejectedError extends Error {
  constructor(readonly reason: OrderRejection) {
    super(reason);
    this.name = 'OrderRejectedError';
  }
}

/**
 * Where orders go: this browser (mock) or the backend, which also notifies
 * the store's POS app in real time.
 */
export interface OrderRepository {
  /** Throws `OrderRejectedError` when the store can't take the order. */
  place(order: NewOrder): Promise<Order>;
  find(ref: OrderRef): Promise<Order | undefined>;
}
