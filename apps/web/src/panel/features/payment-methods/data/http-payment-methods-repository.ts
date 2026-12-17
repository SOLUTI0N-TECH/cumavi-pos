import { ApiError, type ApiClient } from '@cumavi-pos/api-client';

import type {
  PaymentMethod,
  PaymentMethodInput,
  PaymentMethodPatch,
  PaymentMethodsRepository,
  PaymentMethodType,
} from '../domain/payment-method';

type ApiMethodType = Exclude<PaymentMethodType, 'bank_transfer'> | 'bankTransfer';
type ApiPaymentMethod = Omit<PaymentMethod, 'type'> & { type: ApiMethodType };

/** The backend spells `bank_transfer` as `bankTransfer`. */
export const methodTypeFromApi = (type: string): PaymentMethodType =>
  (type === 'bankTransfer' ? 'bank_transfer' : type) as PaymentMethodType;
const methodTypeToApi = (type: PaymentMethodType): ApiMethodType => (type === 'bank_transfer' ? 'bankTransfer' : type);

export const paymentMethodFromApi = (method: ApiPaymentMethod): PaymentMethod => ({ ...method, type: methodTypeFromApi(method.type) });

/** `/v1/payment-methods` (B4). */
export class HttpPaymentMethodsRepository implements PaymentMethodsRepository {
  constructor(private readonly api: ApiClient) {}

  async list(includeInactive: boolean): Promise<PaymentMethod[]> {
    return (await this.api.get<ApiPaymentMethod[]>('/payment-methods', { query: { includeInactive } })).map(paymentMethodFromApi);
  }

  async create(input: PaymentMethodInput): Promise<PaymentMethod> {
    return paymentMethodFromApi(await this.api.post<ApiPaymentMethod>('/payment-methods', { ...input, type: methodTypeToApi(input.type) }));
  }

  async update(id: string, patch: PaymentMethodPatch): Promise<PaymentMethod> {
    const { qrFileId, ...rest } = patch;
    // The backend can replace the QR image but not remove it yet.
    if (qrFileId === null && Object.keys(rest).length === 0) {
      throw new ApiError({ status: 422, code: 'validationFailed', message: 'Removing the QR image is not available yet' });
    }
    return paymentMethodFromApi(await this.api.patch<ApiPaymentMethod>(`/payment-methods/${encodeURIComponent(id)}`, rest));
  }

  async reorder(ids: string[]): Promise<void> {
    await this.api.put('/payment-methods/order', { ids });
  }

  async uploadQr(id: string, file: File): Promise<PaymentMethod> {
    const body = new FormData();
    body.append('file', file);
    return paymentMethodFromApi(await this.api.post<ApiPaymentMethod>(`/payment-methods/${encodeURIComponent(id)}/qr`, body));
  }
}
