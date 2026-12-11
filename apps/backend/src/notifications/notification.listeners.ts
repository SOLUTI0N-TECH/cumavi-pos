import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import {
  type CashDifferenceEvent,
  DOMAIN_EVENTS,
  type OrderCreatedEvent,
  type PurchaseReceivedEvent,
  type StockLowEvent,
  type TransferSentEvent,
} from '../common/events/domain-events';
import { NotificationsService } from './notifications.service';

/** Qué eventos avisan a quién (archivos-y-notificaciones.md §2). */
@Injectable()
export class NotificationListeners {
  private readonly logger = new Logger(NotificationListeners.name);

  constructor(private readonly notifications: NotificationsService) {}

  @OnEvent(DOMAIN_EVENTS.orderCreated, { async: true })
  async orderCreated(event: OrderCreatedEvent) {
    await this.safe(() =>
      this.notifications.notify({
        businessId: event.businessId,
        branchId: event.branchId,
        permission: 'order.view',
        type: 'order.created',
        title: `Nuevo pedido ${event.displayNumber}`,
        body: `${event.customerName} · Bs ${event.total}`,
        data: { orderId: event.orderId },
      }),
    );
  }

  @OnEvent(DOMAIN_EVENTS.cashDifference, { async: true })
  async cashDifference(event: CashDifferenceEvent) {
    const missing = event.difference.startsWith('-');
    const amount = event.difference.replace(/^-/, '');
    await this.safe(() =>
      this.notifications.notify({
        businessId: event.businessId,
        branchId: event.branchId,
        permission: 'cash.view_all_sessions',
        type: 'cash_session.difference',
        title: `Cierre de ${event.registerName} con diferencia`,
        body: `${missing ? 'Faltan' : 'Sobran'} Bs ${amount}`,
        data: { cashSessionId: event.sessionId },
        exceptUserId: event.closedByUserId,
      }),
    );
  }

  @OnEvent(DOMAIN_EVENTS.transferSent, { async: true })
  async transferSent(event: TransferSentEvent) {
    await this.safe(() =>
      this.notifications.notify({
        businessId: event.businessId,
        branchId: event.toBranchId,
        permission: 'stock.transfer_receive',
        type: 'transfer.sent',
        title: `Transferencia ${event.displayNumber} en camino`,
        body: `Desde ${event.fromBranchName}`,
        data: { transferId: event.transferId },
        exceptUserId: event.sentByUserId,
      }),
    );
  }

  @OnEvent(DOMAIN_EVENTS.purchaseReceived, { async: true })
  async purchaseReceived(event: PurchaseReceivedEvent) {
    await this.safe(() =>
      this.notifications.notify({
        businessId: event.businessId,
        branchId: event.branchId,
        permission: 'purchase.view',
        type: 'purchase.received',
        title: `Llegó mercadería de ${event.displayNumber}`,
        body: `${event.supplierName} · ${event.units} ${
          event.units === 1 ? 'unidad' : 'unidades'
        }${event.complete ? ' · completa' : ''}`,
        data: { purchaseOrderId: event.purchaseOrderId },
        exceptUserId: event.receivedByUserId,
      }),
    );
  }

  /**
   * Una o varias variantes cruzaron su mínimo (INV-R10). Avisa también a
   * quien vendió: en una tienda de una persona, es quien tiene que reponer.
   */
  @OnEvent(DOMAIN_EVENTS.stockLow, { async: true })
  async stockLow(event: StockLowEvent) {
    const [first] = event.items;
    const single = event.items.length === 1;
    const name = first.variantLabel
      ? `${first.productName} ${first.variantLabel}`
      : first.productName;
    await this.safe(() =>
      this.notifications.notify({
        businessId: event.businessId,
        branchId: event.branchId,
        permission: 'stock.adjust',
        type: 'stock.low',
        title: single
          ? `Stock bajo: ${name}`
          : `${event.items.length} productos bajo el mínimo`,
        body: single
          ? `Quedan ${first.quantity} · mínimo ${first.minStock} · ${event.branchName}`
          : `${name} y otros · ${event.branchName}`,
        data: single
          ? { branchId: event.branchId, variantId: first.variantId }
          : { branchId: event.branchId },
      }),
    );
  }

  /** Un aviso que falla nunca rompe la operación que lo generó. */
  private async safe(fn: () => Promise<void>) {
    try {
      await fn();
    } catch (error) {
      this.logger.warn(`Notification failed: ${(error as Error).message}`);
    }
  }
}
