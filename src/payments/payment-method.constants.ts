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
