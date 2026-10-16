import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  PaymentMethod,
  PaymentMethodInput,
  PaymentMethodPatch,
  PaymentMethodsRepository,
} from '../domain/payment-method';

/** `/v1/payment-methods` (B4). */
export class HttpPaymentMethodsRepository implements PaymentMethodsRepository {
  constructor(private readonly api: ApiClient) {}

  list(includeInactive: boolean): Promise<PaymentMethod[]> {
    return this.api.get<PaymentMethod[]>('/payment-methods', { query: { includeInactive } });
  }

  create(input: PaymentMethodInput): Promise<PaymentMethod> {
    return this.api.post<PaymentMethod>('/payment-methods', input);
  }

  update(id: string, patch: PaymentMethodPatch): Promise<PaymentMethod> {
    return this.api.patch<PaymentMethod>(`/payment-methods/${encodeURIComponent(id)}`, patch);
  }

  async reorder(ids: string[]): Promise<void> {
    await this.api.put('/payment-methods/order', { ids });
  }

  uploadQr(id: string, file: File): Promise<PaymentMethod> {
    const body = new FormData();
    body.append('file', file);
    return this.api.post<PaymentMethod>(`/payment-methods/${encodeURIComponent(id)}/qr`, body);
  }
}
