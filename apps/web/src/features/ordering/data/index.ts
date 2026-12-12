import { isApiEnabled } from '@/shared/lib/api';

import type { OrderRepository } from '../domain/order-repository';
import { HttpOrderRepository } from './http-order-repository';
import { LocalOrderRepository } from './local-order-repository';

let repository: OrderRepository | undefined;

/**
 * The order destination for client components: the backend when
 * `NEXT_PUBLIC_API_URL` is set, this browser otherwise.
 */
export function orderRepository(): OrderRepository {
  repository ??= isApiEnabled() ? new HttpOrderRepository() : new LocalOrderRepository();
  return repository;
}
