/** Eventos de dominio que generan notificaciones (se emiten después del commit). */
export const DOMAIN_EVENTS = {
  orderCreated: 'order.created',
  cashDifference: 'cash_session.difference',
  transferSent: 'transfer.sent',
  purchaseReceived: 'purchase.received',
} as const;

export interface OrderCreatedEvent {
  businessId: string;
  branchId: string;
  orderId: string;
  displayNumber: string;
  total: string;
  customerName: string;
}

export interface CashDifferenceEvent {
  businessId: string;
  branchId: string;
  sessionId: string;
  registerName: string;
  difference: string;
  closedByUserId: string;
}

export interface TransferSentEvent {
  businessId: string;
  toBranchId: string;
  transferId: string;
  displayNumber: string;
  fromBranchName: string;
  sentByUserId: string;
}

export interface PurchaseReceivedEvent {
  businessId: string;
  branchId: string;
  purchaseOrderId: string;
  displayNumber: string;
  supplierName: string;
  units: number;
  /** Ya llegó todo lo pedido. */
  complete: boolean;
  receivedByUserId: string;
}
