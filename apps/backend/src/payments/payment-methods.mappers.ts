import type { PaymentMethod } from './entities/payment-method.entity';
import {
  type ApiPaymentMethodType,
  toApiPaymentMethodType,
} from './payment-method.constants';

export interface PaymentMethodDto {
  id: string;
  name: string;
  type: ApiPaymentMethodType;
  isCash: boolean;
  isActive: boolean;
  showOnline: boolean;
  requiresReference: boolean;
  details: string | null;
  qrUrl: string | null;
  sortOrder: number;
}

export function toPaymentMethodDto(
  method: PaymentMethod,
  qrUrls: Map<string, string>,
): PaymentMethodDto {
  return {
    id: method.id,
    name: method.name,
    type: toApiPaymentMethodType(method.type),
    isCash: method.is_cash,
    isActive: method.is_active,
    showOnline: method.show_online,
    requiresReference: method.requires_reference,
    details: method.details,
    qrUrl: method.qr_file_id ? (qrUrls.get(method.qr_file_id) ?? null) : null,
    sortOrder: method.sort_order,
  };
}
