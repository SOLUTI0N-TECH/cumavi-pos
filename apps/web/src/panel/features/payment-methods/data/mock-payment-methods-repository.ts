import { ApiError } from '@cumavi-pos/api-client';

import { mockDelay } from '@/panel/shared/mock-delay';
import {
  canDeactivate,
  type PaymentMethod,
  type PaymentMethodInput,
  type PaymentMethodPatch,
  paymentMethodNameProblem,
  type PaymentMethodsRepository,
} from '../domain/payment-method';

// Demo payment methods per business, with the rules of metodos-de-pago.md §4.

const states = new Map<string, PaymentMethod[]>();
let counter = 0;

const method = (fields: Partial<PaymentMethod> & Pick<PaymentMethod, 'id' | 'name' | 'type' | 'sortOrder'>): PaymentMethod => ({
  isCash: fields.type === 'cash',
  isActive: true,
  showOnline: false,
  requiresReference: false,
  details: null,
  qrUrl: null,
  ...fields,
});

function seed(businessId: string): PaymentMethod[] {
  if (businessId !== 'business-illimani') {
    return [method({ id: `${businessId}-cash`, name: 'Efectivo', type: 'cash', sortOrder: 1 })];
  }
  return [
    method({ id: 'method-cash', name: 'Efectivo', type: 'cash', sortOrder: 1, showOnline: true, details: 'Pagas al recoger o al recibir tu pedido.' }),
    method({
      id: 'method-qr',
      name: 'QR Simple',
      type: 'qr',
      sortOrder: 2,
      showOnline: true,
      requiresReference: true,
      details: 'Banco Unión · Illimani Store SRL. Envía el comprobante por WhatsApp.',
    }),
    method({ id: 'method-card', name: 'Tarjeta', type: 'card', sortOrder: 3 }),
    method({
      id: 'method-transfer',
      name: 'Transferencia',
      type: 'bank_transfer',
      sortOrder: 4,
      showOnline: true,
      requiresReference: true,
      details: 'BNB · Cuenta 1000-123456 · Illimani Store SRL · NIT 1023456027',
    }),
    method({ id: 'method-tigo', name: 'Tigo Money', type: 'other', sortOrder: 5, isActive: false, requiresReference: true }),
  ];
}

/** Demo methods of a business, shared with the cash mock (method names in the sales). */
export function mockPaymentMethods(businessId: string): PaymentMethod[] {
  let state = states.get(businessId);
  if (!state) {
    state = seed(businessId);
    states.set(businessId, state);
  }
  return state;
}

export function resetMockPaymentMethods(businessId: string): void {
  states.delete(businessId);
}

const error = (status: number, code: string) => new ApiError({ status, code, message: code });

export class MockPaymentMethodsRepository implements PaymentMethodsRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(includeInactive: boolean): Promise<PaymentMethod[]> {
    await this.delay();
    return mockPaymentMethods(this.businessId)
      .filter((candidate) => includeInactive || candidate.isActive)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((candidate) => ({ ...candidate }));
  }

  async create(input: PaymentMethodInput): Promise<PaymentMethod> {
    await this.delay();
    const methods = mockPaymentMethods(this.businessId);
    this.assertName(input.name);
    // PAG-R2: exactly one cash method.
    if (input.type === 'cash') throw error(409, 'cashMethodExists');
    const created = method({
      id: `method-${(counter += 1)}`,
      name: input.name.trim(),
      type: input.type,
      sortOrder: Math.max(0, ...methods.map((candidate) => candidate.sortOrder)) + 1,
      showOnline: input.showOnline,
      requiresReference: input.requiresReference,
      details: input.details?.trim() || null,
    });
    methods.push(created);
    return { ...created };
  }

  async update(id: string, patch: PaymentMethodPatch): Promise<PaymentMethod> {
    await this.delay();
    const methods = mockPaymentMethods(this.businessId);
    const found = this.find(id);
    if (patch.name !== undefined) this.assertName(patch.name, id);
    if (patch.isActive === false && !canDeactivate(methods.filter((candidate) => candidate.isActive), id)) {
      throw error(409, 'paymentMethodRequired');
    }
    Object.assign(found, {
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.showOnline !== undefined ? { showOnline: patch.showOnline } : {}),
      ...(patch.requiresReference !== undefined ? { requiresReference: patch.requiresReference } : {}),
      ...(patch.details !== undefined ? { details: patch.details?.trim() || null } : {}),
      ...(patch.isActive !== undefined ? { isActive: patch.isActive } : {}),
      ...(patch.qrFileId === null ? { qrUrl: null } : {}),
    });
    return { ...found };
  }

  async reorder(ids: string[]): Promise<void> {
    await this.delay();
    const methods = mockPaymentMethods(this.businessId);
    if (ids.length !== methods.length || methods.some((candidate) => !ids.includes(candidate.id))) {
      throw error(404, 'paymentMethodNotFound');
    }
    ids.forEach((id, index) => {
      this.find(id).sortOrder = index + 1;
    });
  }

  async uploadQr(id: string, file: File): Promise<PaymentMethod> {
    await this.delay();
    const found = this.find(id);
    // The browser's preview URL stands in for the stored file.
    found.qrUrl = URL.createObjectURL(file);
    return { ...found };
  }

  private find(id: string): PaymentMethod {
    const found = mockPaymentMethods(this.businessId).find((candidate) => candidate.id === id);
    if (!found) throw error(404, 'paymentMethodNotFound');
    return found;
  }

  private assertName(name: string, exceptId?: string): void {
    const problem = paymentMethodNameProblem(mockPaymentMethods(this.businessId), name, exceptId);
    if (problem === 'paymentMethodNameInvalid') throw error(422, problem);
    if (problem) throw error(409, problem);
  }
}
