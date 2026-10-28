import type { AdminBusinessDetail } from '@/features/businesses/domain/admin-business';
import {
  addDays,
  addMonths,
  type BillingMethod,
  type BillingSettings,
  INVOICE_LEAD_DAYS,
  nextPeriodStart,
  type PaymentReport,
  type Plan,
  type SubscriptionInvoice,
} from '../domain/subscription';

// Demo plans, billing details and payment history. The pilot businesses pay,
// owe or expired; the rest registered in the last weeks and are on trial.

export type PlanRecord = Omit<Plan, 'subscriberCount'>;

export interface SubscriptionRecord {
  businessId: string;
  planId: string;
  startedAt: string;
  trialEndsAt: string;
  cancelledAt: string | null;
  cancelReason: string | null;
  report: PaymentReport | null;
}

export interface SubscriptionsState {
  plans: PlanRecord[];
  records: Map<string, SubscriptionRecord>;
  invoices: SubscriptionInvoice[];
  settings: BillingSettings;
  /** Last charge number used (`SUS-0001`…). */
  counter: number;
}

export const DEFAULT_PLAN: PlanRecord = {
  id: 'plan-monthly',
  name: 'Mensual',
  description: 'Todo CUMAVI POS: app, panel, tienda en línea, sucursales y equipo sin límite.',
  price: 100,
  intervalMonths: 1,
  trialDays: 90,
  isDefault: true,
  isActive: true,
  createdAt: '2026-09-20T12:00:00Z',
};

interface DemoPayment {
  /** Fixed time, or days after the end of the trial (negative: before). */
  at: string | { afterTrial: number };
  periods: number;
  method: BillingMethod;
  reference: string;
  recordedBy: string;
}

interface DemoHistory {
  payments?: DemoPayment[];
  cancelled?: [at: string, reason: string];
  report?: Pick<PaymentReport, 'periods' | 'method' | 'reference' | 'note' | 'reportedBy'> & { hoursAgo: number };
}

const HISTORIES: Record<string, DemoHistory> = {
  'business-dona-lucia': {
    payments: [{ at: { afterTrial: -1 }, periods: 3, method: 'qr', reference: 'QR-55120934', recordedBy: 'Ana Vargas' }],
  },
  'business-san-roque': {
    payments: [{ at: { afterTrial: -1 }, periods: 1, method: 'bank_transfer', reference: 'TRF-0098812', recordedBy: 'Ana Vargas' }],
    report: {
      periods: 1,
      method: 'qr',
      reference: 'QR-77120391',
      note: 'Ya pagué el próximo mes por QR desde la cuenta de la farmacia.',
      reportedBy: 'Daniela Ríos',
      hoursAgo: 20,
    },
  },
  // Paid six months in advance during the trial: they start when the trial ends.
  'business-tornillo': {
    payments: [{ at: '2026-10-10T15:00:00Z', periods: 6, method: 'bank_transfer', reference: 'TRF-0045821', recordedBy: 'Ana Vargas' }],
  },
  'business-don-pepe': {
    cancelled: ['2026-10-02T11:30:00Z', 'El negocio cerró; el dueño pidió dar de baja la cuenta.'],
  },
};

export function invoiceNumber(counter: number): string {
  return `SUS-${String(counter).padStart(4, '0')}`;
}

/** Fresh demo state for these businesses at `now`. */
export function demoSubscriptionsState(businesses: readonly AdminBusinessDetail[], now = Date.now()): SubscriptionsState {
  const state: SubscriptionsState = {
    plans: [{ ...DEFAULT_PLAN }],
    records: new Map(),
    invoices: [],
    settings: {
      bankName: 'Banco Unión',
      accountNumber: '10000045566778',
      accountHolder: 'CUMAVI POS',
      whatsapp: '+59170000000',
      qrImageUrl: null,
      updatedAt: '2026-09-20T12:00:00Z',
    },
    counter: 0,
  };
  const payments: { business: AdminBusinessDetail; payment: DemoPayment; paidAt: string }[] = [];

  for (const business of businesses) {
    const record = newRecord(business, DEFAULT_PLAN);
    const history = HISTORIES[business.id];
    if (history?.cancelled) [record.cancelledAt, record.cancelReason] = history.cancelled;
    if (history?.report) {
      const { hoursAgo, ...report } = history.report;
      record.report = {
        ...report,
        id: `report-${business.id}`,
        amount: DEFAULT_PLAN.price * report.periods,
        proofUrl: null,
        reportedAt: new Date(now - hoursAgo * 60 * 60 * 1000).toISOString(),
        status: 'pending',
        rejectedReason: null,
      };
    }
    state.records.set(business.id, record);
    for (const payment of history?.payments ?? []) {
      const paidAt = typeof payment.at === 'string' ? payment.at : addDays(record.trialEndsAt, payment.at.afterTrial);
      payments.push({ business, payment, paidAt });
    }
  }

  // Numbered in the order they happened, like the API would have.
  for (const { business, payment, paidAt } of payments.sort((a, b) => a.paidAt.localeCompare(b.paidAt))) {
    const record = state.records.get(business.id)!;
    const paidThrough = state.invoices
      .filter((invoice) => invoice.businessId === business.id && invoice.status === 'paid')
      .reduce<string | null>((latest, invoice) => (!latest || invoice.periodEnd > latest ? invoice.periodEnd : latest), null);
    const start = nextPeriodStart({ trialEndsAt: record.trialEndsAt, paidThrough }, Date.parse(paidAt));
    state.counter += 1;
    const leadTime = addDays(start, -INVOICE_LEAD_DAYS);
    state.invoices.push({
      id: `sub-invoice-${state.counter}`,
      number: invoiceNumber(state.counter),
      businessId: business.id,
      businessName: business.name,
      planName: DEFAULT_PLAN.name,
      periods: payment.periods,
      periodStart: start,
      periodEnd: addMonths(start, DEFAULT_PLAN.intervalMonths * payment.periods),
      amount: DEFAULT_PLAN.price * payment.periods,
      status: 'paid',
      issuedAt: leadTime < paidAt ? leadTime : paidAt,
      dueAt: start,
      paidAt,
      method: payment.method,
      reference: payment.reference,
      proofUrl: null,
      recordedBy: payment.recordedBy,
      note: null,
      voidedAt: null,
      voidCause: null,
      voidReason: null,
    });
  }
  return state;
}

/** SUS-R1: every business starts on the default plan's trial, from its registration. */
export function newRecord(business: Pick<AdminBusinessDetail, 'id' | 'createdAt'>, plan: PlanRecord): SubscriptionRecord {
  return {
    businessId: business.id,
    planId: plan.id,
    startedAt: business.createdAt,
    trialEndsAt: addDays(business.createdAt, plan.trialDays),
    cancelledAt: null,
    cancelReason: null,
    report: null,
  };
}
