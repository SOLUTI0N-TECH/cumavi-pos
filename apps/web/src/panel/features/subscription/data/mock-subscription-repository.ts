import { ApiError } from '@cumavi-pos/api-client';

import { mockDelay } from '@/panel/shared/mock-delay';
import { boliviaTime } from '@/panel/shared/mock-time';
import {
  type BusinessSubscription,
  GRACE_DAYS,
  type PaymentReportInput,
  reportAmount,
  reportProblem,
  type SubscriptionRepository,
  type SubscriptionStatusInfo,
} from '../domain/subscription';

const DAY = 24 * 60 * 60 * 1000;
const failure = (status: number, code: string) => new ApiError({ status, code, message: code });

/**
 * Demo subscription: the free trial of Illimani Store ends in six days and its
 * first charge is issued, so the owner can see how to pay and report it. The
 * superadmin demo confirms reports on its own data.
 */
function demoSubscription(now: number): BusinessSubscription {
  const trialEndsAt = boliviaTime(12, 0, -6, now);
  const periodEnd = new Date(Date.parse(trialEndsAt));
  periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
  const pending = {
    id: 'sub-invoice-42',
    number: 'SUS-0042',
    periods: 1,
    periodStart: trialEndsAt,
    periodEnd: periodEnd.toISOString(),
    amount: 100,
    status: 'pending' as const,
    dueAt: trialEndsAt,
    paidAt: null,
    method: null,
    reference: null,
  };
  return {
    status: 'trialing',
    trialEndsAt,
    periodEnd: trialEndsAt,
    graceEndsAt: new Date(Date.parse(trialEndsAt) + GRACE_DAYS * DAY).toISOString(),
    readOnly: false,
    plan: {
      name: 'Mensual',
      description: 'Todo CUMAVI POS: app, panel, tienda en línea, sucursales y equipo sin límite.',
      price: 100,
      intervalMonths: 1,
    },
    paidThrough: null,
    cancelledAt: null,
    pendingInvoice: pending,
    paymentReport: null,
    invoices: [pending],
    instructions: {
      bankName: 'Banco Unión',
      accountNumber: '10000045566778',
      accountHolder: 'CUMAVI POS',
      whatsapp: '+59170000000',
      qrImageUrl: null,
    },
  };
}

const subscriptions = new Map<string, BusinessSubscription>();

export class MockSubscriptionRepository implements SubscriptionRepository {
  constructor(
    private readonly businessId: string,
    /** Who reports, as the session knows them. */
    private readonly reporterName: string,
    private readonly delay: () => Promise<void> = mockDelay,
    private readonly now: () => number = Date.now,
  ) {}

  async status(): Promise<SubscriptionStatusInfo> {
    await this.delay();
    const { status, trialEndsAt, periodEnd, graceEndsAt, readOnly } = this.subscription();
    return { status, trialEndsAt, periodEnd, graceEndsAt, readOnly };
  }

  async get(): Promise<BusinessSubscription> {
    await this.delay();
    return structuredClone(this.subscription());
  }

  async reportPayment(input: PaymentReportInput): Promise<BusinessSubscription> {
    await this.delay();
    const subscription = this.subscription();
    if (subscription.paymentReport?.status === 'pending') throw failure(409, 'paymentReportPending');
    const problem = reportProblem(input);
    if (problem) throw failure(400, problem);
    subscription.paymentReport = {
      id: `report-${this.now()}`,
      periods: input.periods,
      amount: reportAmount(subscription, input.periods),
      method: input.method,
      reference: input.reference?.trim() || null,
      // The browser's preview URL stands in for the stored file.
      proofUrl: input.proof ? URL.createObjectURL(input.proof) : null,
      note: input.note?.trim() || null,
      reportedAt: new Date(this.now()).toISOString(),
      reportedBy: this.reporterName,
      status: 'pending',
      rejectedReason: null,
    };
    return structuredClone(subscription);
  }

  private subscription(): BusinessSubscription {
    let subscription = subscriptions.get(this.businessId);
    if (!subscription) {
      subscription = demoSubscription(this.now());
      subscriptions.set(this.businessId, subscription);
    }
    return subscription;
  }
}

/** Fresh demo state, for tests. */
export function resetMockSubscriptions(): void {
  subscriptions.clear();
}
