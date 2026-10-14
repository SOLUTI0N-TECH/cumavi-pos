export const PAYMENT_METHOD_TYPES = [
  'cash',
  'qr',
  'card',
  'bank_transfer',
  'other',
] as const;
export type PaymentMethodType = (typeof PAYMENT_METHOD_TYPES)[number];

/** Nombre por defecto de cada tipo al crear el negocio. */
export const DEFAULT_PAYMENT_METHOD_NAMES: Record<PaymentMethodType, string> = {
  cash: 'Efectivo',
  qr: 'QR',
  card: 'Tarjeta',
  bank_transfer: 'Transferencia',
  other: 'Otro',
};

/** Tipos en la API, con los nombres de la app (`bankTransfer`). */
export const API_PAYMENT_METHOD_TYPES = [
  'cash',
  'qr',
  'card',
  'bankTransfer',
  'other',
] as const;
export type ApiPaymentMethodType = (typeof API_PAYMENT_METHOD_TYPES)[number];

export const toApiPaymentMethodType = (
  type: PaymentMethodType,
): ApiPaymentMethodType => (type === 'bank_transfer' ? 'bankTransfer' : type);

export const toDbPaymentMethodType = (
  type: ApiPaymentMethodType,
): PaymentMethodType => (type === 'bankTransfer' ? 'bank_transfer' : type);
