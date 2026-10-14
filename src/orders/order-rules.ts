import { conflict } from '../common/errors/app-error';
import type { OrderStatus } from './entities/order.entity';

/**
 * Transiciones manuales (ECO-R8). `delivered` solo se alcanza cobrando el
 * pedido (ECO-R9), desde `ready`.
 */
const MANUAL_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['confirmed', 'cancelled'],
  confirmed: ['ready', 'cancelled'],
  ready: ['cancelled'],
  delivered: [],
  cancelled: [],
};

export function assertTransition(from: OrderStatus, to: OrderStatus): void {
  if (!MANUAL_TRANSITIONS[from].includes(to)) {
    throw conflict(
      'invalidOrderTransition',
      `Cannot go from ${from} to ${to}`,
      {
        from,
        to,
      },
    );
  }
}

/** ECO-R10: se edita mientras está nuevo o confirmado. */
export function assertEditable(status: OrderStatus): void {
  if (status !== 'new' && status !== 'confirmed') {
    throw conflict('orderNotEditable', 'The order can no longer be edited', {
      status,
    });
  }
}

export function assertCanCheckout(status: OrderStatus): void {
  if (status !== 'ready') {
    throw conflict(
      'invalidOrderTransition',
      'Mark the order as ready before charging it',
      { from: status, to: 'delivered' },
    );
  }
}
