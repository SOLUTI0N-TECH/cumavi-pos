import { z } from 'zod';

import { isValidMobile, normalizePhone } from '@/features/ordering/domain/bolivian-phone';
import { normalizeText } from '@/panel/features/catalog/domain/codes';

// Suppliers of the business (docs/modulos/compras.md §2, COM-R9): shared by
// every branch, deactivated instead of deleted once they have orders.

export interface Supplier {
  id: string;
  name: string;
  /** NIT. */
  taxId: string | null;
  /** Person the business talks to. */
  contactName: string | null;
  /** Mobile (WhatsApp) or landline, digits only. */
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  isActive: boolean;
  createdAt: string;
  /** Orders that are not drafts or cancelled. */
  orderCount: number;
  /** What the business still owes this supplier. */
  due: number;
}

export interface SupplierInput {
  name: string;
  taxId: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
}

export type SupplierPatch = Partial<SupplierInput> & { isActive?: boolean };

const optionalText = (max: number) => z.string().trim().max(max, { message: 'tooLong' });

/** Formats per field; messages are validation codes. */
export const supplierSchema = z.object({
  name: z.string().trim().min(2, { message: 'supplierNameInvalid' }).max(80, { message: 'supplierNameInvalid' }),
  taxId: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{5,15}$/.test(value), { message: 'invalidTaxId' }),
  contactName: optionalText(80),
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{7,8}$/.test(normalizePhone(value)), { message: 'invalidPhone' }),
  email: z
    .string()
    .trim()
    .max(120, { message: 'tooLong' })
    .refine((value) => value === '' || z.email().safeParse(value).success, { message: 'invalidEmail' }),
  address: optionalText(160),
  note: optionalText(300),
});

export type SupplierForm = z.input<typeof supplierSchema>;

export function emptySupplierForm(): SupplierForm {
  return { name: '', taxId: '', contactName: '', phone: '', email: '', address: '', note: '' };
}

export function supplierToForm(supplier: Supplier): SupplierForm {
  return {
    name: supplier.name,
    taxId: supplier.taxId ?? '',
    contactName: supplier.contactName ?? '',
    phone: supplier.phone ?? '',
    email: supplier.email ?? '',
    address: supplier.address ?? '',
    note: supplier.note ?? '',
  };
}

/** Form → API input: empty fields become null, the phone only its digits. */
export function formToSupplierInput(form: z.output<typeof supplierSchema>): SupplierInput {
  const orNull = (value: string) => value || null;
  return {
    name: form.name,
    taxId: orNull(form.taxId),
    contactName: orNull(form.contactName),
    phone: form.phone ? normalizePhone(form.phone) : null,
    email: orNull(form.email.toLowerCase()),
    address: orNull(form.address),
    note: orNull(form.note),
  };
}

/** Only the fields that changed, for the PATCH. */
export function changedSupplierFields(before: Supplier, after: SupplierInput): Partial<SupplierInput> {
  return Object.fromEntries(
    (Object.keys(after) as (keyof SupplierInput)[])
      .filter((key) => before[key] !== after[key])
      .map((key) => [key, after[key]]),
  ) as Partial<SupplierInput>;
}

/** COM-R9: unique name in the business, ignoring case and accents. */
export function supplierNameTaken(suppliers: readonly Supplier[], name: string, exceptId?: string): boolean {
  const wanted = normalizeText(name);
  return suppliers.some((supplier) => supplier.id !== exceptId && normalizeText(supplier.name) === wanted);
}

/** WhatsApp works only with a mobile number. */
export function supplierWhatsApp(supplier: Pick<Supplier, 'phone'>): string | null {
  return supplier.phone && isValidMobile(supplier.phone) ? normalizePhone(supplier.phone) : null;
}
