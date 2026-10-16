import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { PaymentMethodsRepository } from '../domain/payment-method';
import { HttpPaymentMethodsRepository } from './http-payment-methods-repository';
import { MockPaymentMethodsRepository } from './mock-payment-methods-repository';

export function paymentMethodsRepository(api: ApiClient, businessId: string): PaymentMethodsRepository {
  return usesMockData('cash') ? new MockPaymentMethodsRepository(businessId) : new HttpPaymentMethodsRepository(api);
}
