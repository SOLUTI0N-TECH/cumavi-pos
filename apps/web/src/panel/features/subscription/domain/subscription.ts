// "Plan y suscripción" of the business (N11): the plan, the free trial, what is
// owed and how to pay Cumavi (BN10), and the payment the owner reports (BN30).
// Model decided on 2026-10-27: about three months free, then Bs 100 a month.
// The superadmin confirms the payments (docs/paneles/panel-plataforma.md §4.4).

export type SubscriptionStatus = 'trialing' | 'active' | 'past_due' | 'expired' | 'cancelled';

export const REPORT_METHODS = ['qr', 'bank_transfer'] as const;
export type ReportMethod = (typeof REPORT_METHODS)[number];

export const REPORT_PERIODS = [1, 2, 3, 6, 12] as const;

/** SUS-R3: days after the due date before the business is read-only. */
export const GRACE_DAYS = 7;
/** The owner sees the banner this many days before the trial or a cancelled plan ends. */
export const BANNER_DAYS = 7;
export const REFERENCE_MAX = 60;
export const NOTE_MAX = 300;
export const PROOF_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const MAX_PROOF_BYTES = 5 * 1024 * 1024;

/** What every member's panel needs to warn about the subscription (BN10 `/status`). */
export interface SubscriptionStatusInfo {
  status: SubscriptionStatus;
  trialEndsAt: string;
  /** End of the trial or of the paid time. */
  periodEnd: string;
  graceEndsAt: string;
  /** SUS-R3: the business sees its data but cannot sell or change anything. */
  readOnly: boolean;
}

export interface BusinessInvoice {
  id: string;
  number: string;
  periods: number;
  periodStart: string;
  periodEnd: string;
  amount: number;
  status: 'pending' | 'paid' | 'void';
  dueAt: string;
  paidAt: string | null;
  method: ReportMethod | 'cash' | 'courtesy' | null;
  reference: string | null;
}

export interface PaymentReport {
  id: string;
  periods: number;
  amount: number;
  method: ReportMethod;
  reference: string | null;
  proofUrl: string | null;
  note: string | null;
  reportedAt: string;
  reportedBy: string;
  status: 'pending' | 'rejected';
  rejectedReason: string | null;
}

/** Where to pay Cumavi, as the superadmin keeps it. */
export interface PaymentInstructions {
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  whatsapp: string | null;
  qrImageUrl: string | null;
}

/** The owner's view (BN10). */
export interface BusinessSubscription extends SubscriptionStatusInfo {
  plan: { name: string; description: string | null; price: number; intervalMonths: number };
  paidThrough: string | null;
  cancelledAt: string | null;
  pendingInvoice: BusinessInvoice | null;
  paymentReport: PaymentReport | null;
  /** Newest first; voided ones are left out. */
  invoices: BusinessInvoice[];
  instructions: PaymentInstructions;
}

export interface PaymentReportInput {
  periods: number;
  method: ReportMethod;
  reference: string | null;
  note: string | null;
  proof: File | null;
}

export interface SubscriptionRepository {
  /** Any member. */
  status(): Promise<SubscriptionStatusInfo>;
  /** Only the owner. */
  get(): Promise<BusinessSubscription>;
  /** BN30: one pending report at a time (`paymentReportPending`). */
  reportPayment(input: PaymentReportInput): Promise<BusinessSubscription>;
}

const DAY = 24 * 60 * 60 * 1000;

/** Whole days from `now` to `iso`, rounded up; negative once it passed. */
export function daysUntil(iso: string, now: number): number {
  return Math.ceil((Date.parse(iso) - now) / DAY);
}

export type BannerKind = 'trialEnding' | 'pastDue' | 'expired' | 'cancelledEnding';

/**
 * The warning of the panel's top: read-only for everyone, the rest only for
 * the owner, who is the one who pays.
 */
export function bannerOf(info: SubscriptionStatusInfo, now: number, isOwner: boolean): BannerKind | null {
  if (info.readOnly) return 'expired';
  if (!isOwner) return null;
  if (info.status === 'past_due') return 'pastDue';
  if (info.status === 'trialing' && daysUntil(info.trialEndsAt, now) <= BANNER_DAYS) return 'trialEnding';
  if (info.status === 'cancelled' && daysUntil(info.periodEnd, now) <= BANNER_DAYS) return 'cancelledEnding';
  return null;
}

/** First problem of a report, as the backend code, or null. */
export function reportProblem(input: PaymentReportInput): string | null {
  if (!(REPORT_PERIODS as readonly number[]).includes(input.periods)) return 'invalidPeriods';
  if (!(REPORT_METHODS as readonly string[]).includes(input.method)) return 'reportMethodRequired';
  if ((input.reference?.length ?? 0) > REFERENCE_MAX) return 'referenceTooLong';
  if ((input.note?.length ?? 0) > NOTE_MAX) return 'noteTooLong';
  if (input.proof && !PROOF_TYPES.includes(input.proof.type)) return 'invalidProofType';
  if (input.proof && input.proof.size > MAX_PROOF_BYTES) return 'proofTooLarge';
  // Without a reference or a photo the team cannot find the payment.
  if (!input.reference?.trim() && !input.proof) return 'referenceOrProofRequired';
  return null;
}

/** Amount of a report: the pending charge when it covers the same periods (its price stays), else the plan's price. */
export function reportAmount(subscription: Pick<BusinessSubscription, 'plan' | 'pendingInvoice'>, periods: number): number {
  const pending = subscription.pendingInvoice;
  return pending && pending.periods === periods ? pending.amount : Math.round(subscription.plan.price * periods * 100) / 100;
}
