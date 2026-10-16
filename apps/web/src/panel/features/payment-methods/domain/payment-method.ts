import { normalizeText } from '@/panel/features/catalog/domain/codes';

// `/v1/payment-methods` (docs/modulos/metodos-de-pago.md). The same methods
// are used by the POS, the cash register and the online store.

export type PaymentMethodType = 'cash' | 'qr' | 'card' | 'bank_transfer' | 'other';

export const PAYMENT_METHOD_TYPES: readonly PaymentMethodType[] = ['cash', 'qr', 'card', 'bank_transfer', 'other'];

export interface PaymentMethod {
  id: string;
  name: string;
  type: PaymentMethodType;
  /** PAG-R1: only the `cash` type counts in the expected cash. */
  isCash: boolean;
  isActive: boolean;
  /** Offered in the online store's checkout. */
  showOnline: boolean;
  /** PAG-R5: the sale must carry the transaction number. */
  requiresReference: boolean;
  /** Shown to online customers: bank account, phone number… */
  details: string | null;
  qrUrl: string | null;
  sortOrder: number;
}

export interface PaymentMethodInput {
  name: string;
  type: PaymentMethodType;
  showOnline: boolean;
  requiresReference: boolean;
  details: string | null;
}

export type PaymentMethodPatch = Partial<Omit<PaymentMethodInput, 'type'>> & {
  isActive?: boolean;
  /** Null removes the QR image. */
  qrFileId?: null;
};

export interface PaymentMethodsRepository {
  list(includeInactive: boolean): Promise<PaymentMethod[]>;
  create(input: PaymentMethodInput): Promise<PaymentMethod>;
  update(id: string, patch: PaymentMethodPatch): Promise<PaymentMethod>;
  /** Every method id in the new order. */
  reorder(ids: string[]): Promise<void>;
  /** `POST /v1/payment-methods/{id}/qr` (multipart, `file`). */
  uploadQr(id: string, file: File): Promise<PaymentMethod>;
}

export const NAME_MIN = 2;
export const NAME_MAX = 40;

/** Name rules; PAG-R3 compares ignoring case and accents. */
export function paymentMethodNameProblem(
  methods: readonly PaymentMethod[],
  name: string,
  exceptId?: string,
): 'paymentMethodNameInvalid' | 'paymentMethodNameTaken' | null {
  const trimmed = name.trim();
  if (trimmed.length < NAME_MIN || trimmed.length > NAME_MAX) return 'paymentMethodNameInvalid';
  const normalized = normalizeText(trimmed);
  return methods.some((method) => method.id !== exceptId && normalizeText(method.name) === normalized)
    ? 'paymentMethodNameTaken'
    : null;
}

/** PAG-R2: always one active method left. */
export function canDeactivate(methods: readonly PaymentMethod[], id: string): boolean {
  return methods.some((method) => method.id !== id && method.isActive);
}

/** PAG-R2: exactly one `cash` method, created with the business; new methods choose among the rest. */
export function typesForNewMethod(): PaymentMethodType[] {
  return PAYMENT_METHOD_TYPES.filter((type) => type !== 'cash');
}
