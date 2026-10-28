import type { Page } from '@cumavi-pos/api-client';

import { isValidReason } from '@/features/businesses/domain/admin-business';

// Plans, subscriptions and charges of the SaaS (docs/paneles/panel-plataforma.md
// §4.4, proposed BP8). Model decided on 2026-10-27: every new business gets a
// free trial of about three months, then pays a monthly plan (Bs 100 for now).
// Charges are recorded by hand in v1 (SUS-R2): QR, bank transfer or cash.

export const SUBSCRIPTION_STATUSES = ['trialing', 'active', 'past_due', 'expired', 'cancelled'] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export const INVOICE_STATUSES = ['pending', 'paid', 'void'] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Filter of the charges list: pending ones split by their due date. */
export const INVOICE_FILTERS = ['pending', 'overdue', 'paid', 'void'] as const;
export type InvoiceFilter = (typeof INVOICE_FILTERS)[number];

export const BILLING_METHODS = ['qr', 'bank_transfer', 'cash'] as const;
export type BillingMethod = (typeof BILLING_METHODS)[number];

/** Courtesy periods are a charge of Bs 0, so the history explains every date. */
export type InvoiceMethod = BillingMethod | 'courtesy';

/** Why a charge was voided: by hand (with a reason) or by another action. */
export type VoidCause = 'manual' | 'replaced' | 'trial_extended' | 'courtesy' | 'cancelled';

/** Length of a plan's period in months. */
export const PLAN_INTERVALS = [1, 3, 6, 12] as const;
/** Periods paid at once. */
export const PAYMENT_PERIODS = [1, 2, 3, 6, 12] as const;
export const EXTEND_TRIAL_DAYS = [7, 15, 30] as const;
export const COURTESY_PERIODS = [1, 2, 3] as const;

/** SUS-R3: days after the due date before the business becomes read-only. */
export const GRACE_DAYS = 7;
/** SUS-R6: the charge of the next period is issued this many days before it starts. */
export const INVOICE_LEAD_DAYS = 7;
/** A trial that ends within these days is "por terminar" in the lists and Inicio. */
export const TRIAL_ENDING_DAYS = 14;
export const MAX_TRIAL_DAYS = 365;
export const REFERENCE_MAX = 60;

export interface Plan {
  id: string;
  name: string;
  description: string | null;
  /** Bs per period. */
  price: number;
  intervalMonths: number;
  /** Free days a new business gets on this plan (SUS-R1). */
  trialDays: number;
  /** New businesses start on it; exactly one plan is the default. */
  isDefault: boolean;
  /** Offered when changing plans; a retired plan keeps its subscribers. */
  isActive: boolean;
  subscriberCount: number;
  createdAt: string;
}

export type PlanInput = Pick<Plan, 'name' | 'description' | 'price' | 'intervalMonths' | 'trialDays' | 'isDefault' | 'isActive'>;

export interface SubscriptionInvoice {
  id: string;
  /** `SUS-0001`. */
  number: string;
  businessId: string;
  businessName: string;
  planName: string;
  periods: number;
  /** Fixed when it is paid (SUS-R7); until then, the period it would cover. */
  periodStart: string;
  periodEnd: string;
  /** Kept as issued: a later price change does not touch it (SUS-R5). */
  amount: number;
  status: InvoiceStatus;
  issuedAt: string;
  dueAt: string;
  paidAt: string | null;
  method: InvoiceMethod | null;
  reference: string | null;
  /** Photo of the receipt sent by the business. */
  proofUrl: string | null;
  /** Who of the team recorded the payment. */
  recordedBy: string | null;
  /** Reason of a courtesy period. */
  note: string | null;
  voidedAt: string | null;
  voidCause: VoidCause | null;
  voidReason: string | null;
}

/** A payment the owner reports from the panel (BN30); the team confirms or rejects it. */
export interface PaymentReport {
  id: string;
  periods: number;
  amount: number;
  method: BillingMethod;
  reference: string | null;
  proofUrl: string | null;
  note: string | null;
  reportedAt: string;
  reportedBy: string;
  status: 'pending' | 'rejected';
  rejectedReason: string | null;
}

export interface Subscription {
  businessId: string;
  businessName: string;
  businessSlug: string;
  ownerName: string;
  ownerPhone: string | null;
  plan: Pick<Plan, 'id' | 'name' | 'price' | 'intervalMonths'>;
  status: SubscriptionStatus;
  startedAt: string;
  trialEndsAt: string;
  /** End of the last paid period (courtesy included); null while nothing was paid. */
  paidThrough: string | null;
  /** End of the trial or of the paid time: the next period starts here. */
  periodEnd: string;
  /** After this the business is read-only (SUS-R3). */
  graceEndsAt: string;
  pendingInvoice: SubscriptionInvoice | null;
  paymentReport: PaymentReport | null;
  lastPaymentAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface SubscriptionDetail extends Subscription {
  /** Newest first. */
  invoices: SubscriptionInvoice[];
}

export interface SubscriptionQuery {
  q?: string;
  status?: SubscriptionStatus;
  /** Only those with a payment reported by the business and not reviewed yet. */
  reported?: boolean;
  /** Trials that end within TRIAL_ENDING_DAYS. */
  endingSoon?: boolean;
  page: number;
  limit: number;
}

export interface InvoiceQuery {
  q?: string;
  status?: InvoiceFilter;
  page: number;
  limit: number;
}

export interface InvoicePage extends Page<SubscriptionInvoice> {
  /** Sum of every charge that matches the filters, not only this page; voided ones only with `status=void`. */
  totalAmount: number;
}

export interface PaymentInput {
  periods: number;
  method: BillingMethod;
  reference: string | null;
  /** ISO time of the payment; never in the future. */
  paidAt: string;
  /** The business's report this payment confirms. */
  reportId: string | null;
}

export interface SubscriptionSummary {
  /** Bs per month of the paying businesses (active and past due). */
  mrr: number;
  byStatus: Record<SubscriptionStatus, number>;
  trialsEnding: number;
  overdue: { count: number; amount: number };
  /** Payments recorded this month in Bolivia (courtesy excluded). */
  collectedThisMonth: { count: number; amount: number };
  pendingReports: number;
}

/** Where businesses pay Cumavi; the panel shows it in "Plan y suscripción". */
export interface BillingSettings {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  /** WhatsApp of Cumavi for receipts and questions (E.164). */
  whatsapp: string | null;
  qrImageUrl: string | null;
  updatedAt: string;
}

export type BillingSettingsInput = Pick<BillingSettings, 'bankName' | 'accountNumber' | 'accountHolder' | 'whatsapp'>;

export interface SubscriptionsRepository {
  list(query: SubscriptionQuery): Promise<Page<Subscription>>;
  get(businessId: string): Promise<SubscriptionDetail>;
  summary(): Promise<SubscriptionSummary>;
  listInvoices(query: InvoiceQuery): Promise<InvoicePage>;
  /** Pays the pending charge, or issues and pays the periods asked (SUS-R7). */
  recordPayment(businessId: string, input: PaymentInput): Promise<SubscriptionDetail>;
  /** Only pending charges; the next one is issued again with the current price. */
  voidInvoice(invoiceId: string, reason: string): Promise<void>;
  extendTrial(businessId: string, days: number, reason: string): Promise<SubscriptionDetail>;
  grantCourtesy(businessId: string, periods: number, reason: string): Promise<SubscriptionDetail>;
  changePlan(businessId: string, planId: string): Promise<SubscriptionDetail>;
  cancel(businessId: string, reason: string): Promise<SubscriptionDetail>;
  resume(businessId: string): Promise<SubscriptionDetail>;
  rejectReport(businessId: string, reason: string): Promise<SubscriptionDetail>;
  listPlans(): Promise<Plan[]>;
  /** Null creates a plan. */
  savePlan(id: string | null, input: PlanInput): Promise<Plan>;
  billingSettings(): Promise<BillingSettings>;
  saveBillingSettings(input: BillingSettingsInput): Promise<BillingSettings>;
  uploadBillingQr(file: File): Promise<BillingSettings>;
}

const DAY = 24 * 60 * 60 * 1000;
const BOLIVIA_OFFSET = 4 * 60 * 60 * 1000;

export function addDays(iso: string, days: number): string {
  return new Date(Date.parse(iso) + days * DAY).toISOString();
}

/** Same day `months` later; Jan 31 + 1 month is the last day of February. */
export function addMonths(iso: string, months: number): string {
  const date = new Date(iso);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString();
}

/** Whole days from `now` to `iso`, rounded up; negative once it passed. */
export function daysUntil(iso: string, now: number): number {
  return Math.ceil((Date.parse(iso) - now) / DAY);
}

type Timeline = Pick<Subscription, 'trialEndsAt' | 'paidThrough' | 'cancelledAt'>;

/** The trial or the paid time, whichever ends later. */
export function periodEndOf(timeline: Pick<Timeline, 'trialEndsAt' | 'paidThrough'>): string {
  const { trialEndsAt, paidThrough } = timeline;
  return paidThrough && paidThrough > trialEndsAt ? paidThrough : trialEndsAt;
}

/**
 * Status from the dates (the server keeps it the same way): in trial until it
 * ends, active while paid, past due during the grace days, then expired.
 */
export function statusAt(timeline: Timeline, now: number): SubscriptionStatus {
  if (timeline.cancelledAt) return 'cancelled';
  if (now < Date.parse(timeline.trialEndsAt)) return 'trialing';
  const end = Date.parse(periodEndOf(timeline));
  if (now < end) return 'active';
  return now < end + GRACE_DAYS * DAY ? 'past_due' : 'expired';
}

/**
 * SUS-R7: a payment continues where the trial or the paid time ends, so paying
 * late in the grace days gives no free days; once expired, it starts the day
 * of the payment.
 */
export function nextPeriodStart(timeline: Pick<Timeline, 'trialEndsAt' | 'paidThrough'>, paidAt: number): string {
  const end = periodEndOf(timeline);
  return paidAt >= Date.parse(end) + GRACE_DAYS * DAY ? new Date(paidAt).toISOString() : end;
}

/** SUS-R6: whether the charge of the next period is due to be issued. */
export function needsInvoice(timeline: Timeline, hasPending: boolean, now: number): boolean {
  if (timeline.cancelledAt || hasPending) return false;
  return now >= Date.parse(periodEndOf(timeline)) - INVOICE_LEAD_DAYS * DAY;
}

/** Bs per month of the paying businesses. */
export function monthlyRevenue(subscriptions: readonly Pick<Subscription, 'status' | 'plan'>[]): number {
  const total = subscriptions
    .filter((subscription) => subscription.status === 'active' || subscription.status === 'past_due')
    .reduce((sum, subscription) => sum + subscription.plan.price / subscription.plan.intervalMonths, 0);
  return Math.round(total * 100) / 100;
}

export function isOverdue(invoice: Pick<SubscriptionInvoice, 'status' | 'dueAt'>, now: number): boolean {
  return invoice.status === 'pending' && Date.parse(invoice.dueAt) <= now;
}

export function matchesInvoiceFilter(invoice: SubscriptionInvoice, filter: InvoiceFilter, now: number): boolean {
  if (filter === 'overdue') return isOverdue(invoice, now);
  if (filter === 'pending') return invoice.status === 'pending' && !isOverdue(invoice, now);
  return invoice.status === filter;
}

export function isTrialEnding(subscription: Pick<Subscription, 'status' | 'trialEndsAt'>, now: number): boolean {
  return subscription.status === 'trialing' && daysUntil(subscription.trialEndsAt, now) <= TRIAL_ENDING_DAYS;
}

/** First day of this month in Bolivia, as an ISO time. */
export function startOfBoliviaMonth(now: number): string {
  const local = new Date(now - BOLIVIA_OFFSET);
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + BOLIVIA_OFFSET).toISOString();
}

/** `YYYY-MM-DD` of a payment date picked in Bolivia: today keeps the time, another day is its noon. */
export function paidAtFromDate(date: string, now: number): string {
  const today = new Date(now - BOLIVIA_OFFSET).toISOString().slice(0, 10);
  return date === today ? new Date(now).toISOString() : new Date(`${date}T16:00:00Z`).toISOString();
}

export type PlanProblems = Partial<Record<'name' | 'price' | 'intervalMonths' | 'trialDays', string>>;

export function validatePlan(input: PlanInput): PlanProblems {
  const problems: PlanProblems = {};
  if (input.name.trim().length < 3) problems.name = 'planNameRequired';
  if (!Number.isFinite(input.price) || input.price <= 0 || input.price > 100_000 || Math.round(input.price * 100) !== input.price * 100) {
    problems.price = 'invalidPrice';
  }
  if (!(PLAN_INTERVALS as readonly number[]).includes(input.intervalMonths)) problems.intervalMonths = 'invalidInterval';
  if (!Number.isInteger(input.trialDays) || input.trialDays < 0 || input.trialDays > MAX_TRIAL_DAYS) {
    problems.trialDays = 'invalidTrialDays';
  }
  return problems;
}

/** First problem of a payment, as the backend code, or null. */
export function paymentProblem(input: PaymentInput, now: number): string | null {
  if (!(PAYMENT_PERIODS as readonly number[]).includes(input.periods)) return 'invalidPeriods';
  if (!(BILLING_METHODS as readonly string[]).includes(input.method)) return 'paymentMethodRequired';
  if (Number.isNaN(Date.parse(input.paidAt))) return 'invalidPaidAt';
  if (Date.parse(input.paidAt) > now + 60_000) return 'paidAtInFuture';
  if ((input.reference?.length ?? 0) > REFERENCE_MAX) return 'referenceTooLong';
  return null;
}

/** Problem of a reason that goes to the audit log (ADM-R2). */
export function reasonProblem(reason: string): string | null {
  return isValidReason(reason) ? null : 'reasonRequired';
}
