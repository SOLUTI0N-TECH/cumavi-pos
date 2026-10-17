import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { CustomersRepository } from '../domain/customer';
import { HttpCustomersRepository } from './http-customers-repository';
import { MockCustomersRepository } from './mock-customers-repository';

/** Demo customers take their totals from the demo sales: simulate `customers` together with `cash`. */
export function customersRepository(api: ApiClient, businessId: string): CustomersRepository {
  return usesMockData('customers') ? new MockCustomersRepository(businessId) : new HttpCustomersRepository(api);
}
