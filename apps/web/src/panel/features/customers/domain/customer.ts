import type { Page } from '@cumavi-pos/api-client';
import { z } from 'zod';

import { isValidMobile, normalizePhone } from '@/features/ordering/domain/bolivian-phone';
import type { OrderSummary } from '@/panel/features/orders/domain/order';
import type { SaleListItem } from '@/panel/features/sales/domain/sale';

// Customers of the business (docs/modulos/clientes.md), shared by every
// branch. Selling to a customer happens in the POS; the panel keeps their data
// and shows what they bought.

export type CustomerSource = 'pos' | 'panel' | 'online_order';

/** CLI-R4: from sales that were not voided, net of returns. */
export interface CustomerTotals {
  spent: number;
  purchases: number;
  lastPurchaseAt: string | null;
}

export interface Customer {
  id: string;
  name: string;
  /** Bolivian mobile, 8 digits; unique in the business (CLI-R1). */
  phone: string | null;
  email: string | null;
  /** CI or NIT. */
  documentNumber: string | null;
  /** Name for the invoice ("razón social"). */
  invoiceName: string | null;
  address: string | null;
  note: string | null;
  source: CustomerSource;
  createdAt: string;
  totals: CustomerTotals;
}

export interface CustomerInput {
  name: string;
  phone: string | null;
  email: string | null;
  documentNumber: string | null;
  invoiceName: string | null;
  address: string | null;
  note: string | null;
}

export type CustomerSort = 'recent' | 'spent' | 'name';

export const CUSTOMER_SORTS: readonly CustomerSort[] = ['recent', 'spent', 'name'];

export interface CustomerQuery {
  /** Name, phone or document. */
  q?: string;
  sort?: CustomerSort;
  page: number;
  limit: number;
}

/** A sale of the customer, in any branch. */
export interface CustomerSale extends SaleListItem {
  branchId: string;
}

export interface CustomersRepository {
  list(query: CustomerQuery): Promise<Page<Customer>>;
  get(id: string): Promise<Customer>;
  /** The id comes from the client: retrying never creates the customer twice. */
  create(id: string, input: CustomerInput): Promise<Customer>;
  update(id: string, patch: Partial<CustomerInput>): Promise<Customer>;
  /** CLI-R3: logical delete; past sales keep the name. */
  remove(id: string): Promise<void>;
  /** `GET /v1/customers/{id}/sales` (needs sale.view_all), every branch. */
  sales(id: string, cursor?: string): Promise<{ items: CustomerSale[]; nextCursor: string | null }>;
  /** `GET /v1/customers/{id}/orders` (needs order.view), every branch, newest first. */
  orders(id: string): Promise<OrderSummary[]>;
}

const optionalText = (max: number) => z.string().trim().max(max, { message: 'tooLong' });

/** CLI-R1 and the format of each field; messages are validation codes. */
export const customerSchema = z.object({
  name: z.string().trim().min(2, { message: 'customerNameTooShort' }).max(80, { message: 'tooLong' }),
  phone: z
    .string()
    .trim()
    .refine((value) => value === '' || isValidMobile(value), { message: 'invalidMobileNumber' }),
  email: z
    .string()
    .trim()
    .max(120, { message: 'tooLong' })
    .refine((value) => value === '' || z.email().safeParse(value).success, { message: 'invalidEmail' }),
  documentNumber: z
    .string()
    .trim()
    .refine((value) => value === '' || /^[0-9A-Za-z-]{4,20}$/.test(value), { message: 'invalidDocument' }),
  invoiceName: optionalText(100),
  address: optionalText(160),
  note: optionalText(300),
});

export type CustomerForm = z.input<typeof customerSchema>;

export function emptyCustomerForm(): CustomerForm {
  return { name: '', phone: '', email: '', documentNumber: '', invoiceName: '', address: '', note: '' };
}

export function customerToForm(customer: Customer): CustomerForm {
  return {
    name: customer.name,
    phone: customer.phone ?? '',
    email: customer.email ?? '',
    documentNumber: customer.documentNumber ?? '',
    invoiceName: customer.invoiceName ?? '',
    address: customer.address ?? '',
    note: customer.note ?? '',
  };
}

/** Form → API input: empty fields become null, the phone only its 8 digits. */
export function formToCustomerInput(form: z.output<typeof customerSchema>): CustomerInput {
  const orNull = (value: string) => value || null;
  return {
    name: form.name,
    phone: form.phone ? normalizePhone(form.phone) : null,
    email: orNull(form.email.toLowerCase()),
    documentNumber: orNull(form.documentNumber.toUpperCase()),
    invoiceName: orNull(form.invoiceName),
    address: orNull(form.address),
    note: orNull(form.note),
  };
}

/** The editable fields of a saved customer, to diff against the form. */
export function inputOf(customer: Customer): CustomerInput {
  return {
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    documentNumber: customer.documentNumber,
    invoiceName: customer.invoiceName,
    address: customer.address,
    note: customer.note,
  };
}

/** Only the fields that changed, for the PATCH. */
export function changedFields(before: CustomerInput, after: CustomerInput): Partial<CustomerInput> {
  return Object.fromEntries(
    (Object.keys(after) as (keyof CustomerInput)[])
      .filter((key) => before[key] !== after[key])
      .map((key) => [key, after[key]]),
  ) as Partial<CustomerInput>;
}

/** CLI-R4 over the customer's sales (any branch). */
export function totalsOf(sales: readonly Pick<SaleListItem, 'status' | 'total' | 'refunded' | 'soldAt'>[]): CustomerTotals {
  const live = sales.filter((sale) => sale.status !== 'cancelled');
  const cents = live.reduce((sum, sale) => sum + Math.round(sale.total * 100) - Math.round(sale.refunded * 100), 0);
  const last = live.reduce<string | null>((latest, sale) => (!latest || sale.soldAt > latest ? sale.soldAt : latest), null);
  return { spent: cents / 100, purchases: live.length, lastPurchaseAt: last };
}

/** WhatsApp link to a Bolivian mobile, with an optional message. */
export function whatsappLink(phone: string, text?: string): string {
  return `https://wa.me/591${normalizePhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}
