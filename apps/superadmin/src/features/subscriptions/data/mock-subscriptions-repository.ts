import { ApiError, type Page } from '@cumavi-pos/api-client';

import { recordAdminAudit } from '@/features/audit/data/demo-audit';
import type { AuditActor } from '@/features/audit/domain/admin-audit';
import type { AdminBusinessDetail } from '@/features/businesses/domain/admin-business';
import { normalizeMobile } from '@/features/businesses/domain/registration';
import { matchesSearch, mockDelay } from '@/shared/search';
import {
  addDays,
  addMonths,
  type BillingSettings,
  type BillingSettingsInput,
  COURTESY_PERIODS,
  EXTEND_TRIAL_DAYS,
  GRACE_DAYS,
  INVOICE_LEAD_DAYS,
  type InvoicePage,
  type InvoiceQuery,
  isOverdue,
  isTrialEnding,
  matchesInvoiceFilter,
  monthlyRevenue,
  needsInvoice,
  nextPeriodStart,
  type PaymentInput,
  paymentProblem,
  periodEndOf,
  type Plan,
  type PlanInput,
  reasonProblem,
  startOfBoliviaMonth,
  statusAt,
  type Subscription,
  type SubscriptionDetail,
  type SubscriptionInvoice,
  type SubscriptionQuery,
  type SubscriptionsRepository,
  SUBSCRIPTION_STATUSES,
  type SubscriptionSummary,
  validatePlan,
  type VoidCause,
} from '../domain/subscription';
import { invoiceNumber, newRecord, type PlanRecord, type SubscriptionRecord, type SubscriptionsState } from './demo-subscriptions';

const failure = (status: number, code: string) => new ApiError({ status, code, message: code });

/**
 * Subscriptions of the demo businesses in memory. Charges are issued when the
 * page reads them, as the server's daily job would (SUS-R6), so the demo moves
 * with the clock.
 */
export class MockSubscriptionsRepository implements SubscriptionsRepository {
  constructor(
    private readonly state: SubscriptionsState,
    /** Businesses of the demo, read live: a new registration gets its trial (SUS-R1). */
    private readonly businesses: () => readonly AdminBusinessDetail[],
    private readonly delay: () => Promise<void> = mockDelay,
    private readonly actor: AuditActor | null = null,
    private readonly now: () => number = Date.now,
  ) {}

  async list({ q = '', status, reported, endingSoon, page, limit }: SubscriptionQuery): Promise<Page<Subscription>> {
    await this.delay();
    const now = this.now();
    const matching = this.views()
      .filter((subscription) => !status || subscription.status === status)
      .filter((subscription) => !reported || subscription.paymentReport?.status === 'pending')
      .filter((subscription) => !endingSoon || isTrialEnding(subscription, now))
      .filter((subscription) =>
        matchesSearch(q, [subscription.businessName, subscription.businessSlug, subscription.ownerName, subscription.ownerPhone?.replace(/\D/g, '')]),
      )
      // Who needs attention first: the paid time that ends soonest.
      .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const start = (page - 1) * limit;
    return { items: structuredClone(matching.slice(start, start + limit)), total: matching.length, page, limit };
  }

  async get(businessId: string): Promise<SubscriptionDetail> {
    await this.delay();
    return this.detail(businessId);
  }

  async summary(): Promise<SubscriptionSummary> {
    await this.delay();
    const now = this.now();
    const views = this.views();
    const monthStart = startOfBoliviaMonth(now);
    const overdue = this.state.invoices.filter((invoice) => isOverdue(invoice, now));
    const collected = this.state.invoices.filter(
      (invoice) => invoice.status === 'paid' && invoice.method !== 'courtesy' && invoice.paidAt! >= monthStart,
    );
    return {
      mrr: monthlyRevenue(views),
      byStatus: Object.fromEntries(
        SUBSCRIPTION_STATUSES.map((status) => [status, views.filter((view) => view.status === status).length]),
      ) as SubscriptionSummary['byStatus'],
      trialsEnding: views.filter((view) => isTrialEnding(view, now)).length,
      overdue: { count: overdue.length, amount: sum(overdue) },
      collectedThisMonth: { count: collected.length, amount: sum(collected) },
      pendingReports: views.filter((view) => view.paymentReport?.status === 'pending').length,
    };
  }

  async listInvoices({ q = '', status, page, limit }: InvoiceQuery): Promise<InvoicePage> {
    await this.delay();
    this.sync();
    const now = this.now();
    const matching = this.state.invoices
      .filter((invoice) => !status || matchesInvoiceFilter(invoice, status, now))
      .filter((invoice) => matchesSearch(q, [invoice.number, invoice.businessName, invoice.reference]))
      .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || b.number.localeCompare(a.number));
    const start = (page - 1) * limit;
    return {
      items: structuredClone(matching.slice(start, start + limit)),
      total: matching.length,
      page,
      limit,
      // Voided charges only add up when they are what was asked for.
      totalAmount: sum(status === 'void' ? matching : matching.filter((invoice) => invoice.status !== 'void')),
    };
  }

  async recordPayment(businessId: string, input: PaymentInput): Promise<SubscriptionDetail> {
    await this.delay();
    const now = this.now();
    const record = this.record(businessId);
    if (record.cancelledAt) throw failure(409, 'subscriptionCancelled');
    const problem = paymentProblem(input, now);
    if (problem) throw failure(400, problem);
    const report = input.reportId ? record.report : null;
    if (input.reportId && (report?.id !== input.reportId || report.status !== 'pending')) throw failure(404, 'reportNotFound');

    const plan = this.plan(record.planId);
    const paidAt = new Date(Date.parse(input.paidAt)).toISOString();
    const periodStart = nextPeriodStart(this.timeline(record), Date.parse(paidAt));
    const paid = {
      status: 'paid' as const,
      periodStart,
      periodEnd: addMonths(periodStart, plan.intervalMonths * input.periods),
      paidAt,
      method: input.method,
      reference: input.reference?.trim() || null,
      proofUrl: report?.proofUrl ?? null,
      recordedBy: this.actor?.name ?? null,
    };
    const pending = this.pendingOf(businessId);
    let invoice: SubscriptionInvoice;
    if (pending && pending.periods === input.periods) {
      // The issued amount stays (SUS-R5); only the period is fixed now (SUS-R7).
      invoice = Object.assign(pending, paid);
    } else {
      if (pending) this.voidInvoiceRecord(pending, 'replaced', null);
      invoice = this.issue(record, plan, { ...paid, periods: input.periods, amount: plan.price * input.periods, dueAt: periodStart });
    }
    if (report) record.report = null;
    this.audit('subscription.payment_recorded', businessId, { to: invoice.number });
    return this.detail(businessId);
  }

  async voidInvoice(invoiceId: string, reason: string): Promise<void> {
    await this.delay();
    const invoice = this.state.invoices.find((candidate) => candidate.id === invoiceId);
    if (!invoice) throw failure(404, 'invoiceNotFound');
    if (invoice.status !== 'pending') throw failure(409, 'invoiceNotPending');
    const problem = reasonProblem(reason);
    if (problem) throw failure(400, problem);
    this.voidInvoiceRecord(invoice, 'manual', reason.trim());
    this.audit('subscription.invoice_voided', invoice.businessId, { to: invoice.number, reason: reason.trim() });
  }

  async extendTrial(businessId: string, days: number, reason: string): Promise<SubscriptionDetail> {
    await this.delay();
    const record = this.record(businessId);
    if (record.cancelledAt) throw failure(409, 'subscriptionCancelled');
    if (!(EXTEND_TRIAL_DAYS as readonly number[]).includes(days)) throw failure(400, 'invalidDays');
    const problem = reasonProblem(reason);
    if (problem) throw failure(400, problem);
    if (this.state.invoices.some((invoice) => invoice.businessId === businessId && invoice.status === 'paid')) {
      throw failure(409, 'trialAlreadyPaid');
    }
    const now = new Date(this.now()).toISOString();
    record.trialEndsAt = addDays(record.trialEndsAt > now ? record.trialEndsAt : now, days);
    const pending = this.pendingOf(businessId);
    if (pending) this.voidInvoiceRecord(pending, 'trial_extended', null);
    this.audit('subscription.trial_extended', businessId, { to: record.trialEndsAt.slice(0, 10), reason: reason.trim() });
    return this.detail(businessId);
  }

  async grantCourtesy(businessId: string, periods: number, reason: string): Promise<SubscriptionDetail> {
    await this.delay();
    const record = this.record(businessId);
    if (record.cancelledAt) throw failure(409, 'subscriptionCancelled');
    if (!(COURTESY_PERIODS as readonly number[]).includes(periods)) throw failure(400, 'invalidPeriods');
    const problem = reasonProblem(reason);
    if (problem) throw failure(400, problem);
    const plan = this.plan(record.planId);
    const now = new Date(this.now()).toISOString();
    const periodStart = nextPeriodStart(this.timeline(record), this.now());
    const pending = this.pendingOf(businessId);
    if (pending) this.voidInvoiceRecord(pending, 'courtesy', null);
    const invoice = this.issue(record, plan, {
      status: 'paid',
      periods,
      amount: 0,
      periodStart,
      periodEnd: addMonths(periodStart, plan.intervalMonths * periods),
      dueAt: periodStart,
      paidAt: now,
      method: 'courtesy',
      recordedBy: this.actor?.name ?? null,
      note: reason.trim(),
    });
    this.audit('subscription.courtesy_granted', businessId, { to: invoice.number, reason: reason.trim() });
    return this.detail(businessId);
  }

  async changePlan(businessId: string, planId: string): Promise<SubscriptionDetail> {
    await this.delay();
    const record = this.record(businessId);
    const plan = this.state.plans.find((candidate) => candidate.id === planId);
    if (!plan) throw failure(404, 'planNotFound');
    if (!plan.isActive) throw failure(409, 'planInactive');
    if (record.planId !== planId) {
      const from = this.plan(record.planId).name;
      // The pending charge keeps its price (SUS-R5); the next ones use the new plan.
      record.planId = planId;
      this.audit('subscription.plan_changed', businessId, { from, to: plan.name });
    }
    return this.detail(businessId);
  }

  async cancel(businessId: string, reason: string): Promise<SubscriptionDetail> {
    await this.delay();
    const record = this.record(businessId);
    if (record.cancelledAt) throw failure(409, 'subscriptionCancelled');
    const problem = reasonProblem(reason);
    if (problem) throw failure(400, problem);
    record.cancelledAt = new Date(this.now()).toISOString();
    record.cancelReason = reason.trim();
    const pending = this.pendingOf(businessId);
    if (pending) this.voidInvoiceRecord(pending, 'cancelled', null);
    this.audit('subscription.cancelled', businessId, { reason: reason.trim() });
    return this.detail(businessId);
  }

  async resume(businessId: string): Promise<SubscriptionDetail> {
    await this.delay();
    const record = this.record(businessId);
    if (!record.cancelledAt) throw failure(409, 'subscriptionNotCancelled');
    record.cancelledAt = null;
    record.cancelReason = null;
    this.audit('subscription.resumed', businessId, {});
    return this.detail(businessId);
  }

  async rejectReport(businessId: string, reason: string): Promise<SubscriptionDetail> {
    await this.delay();
    const record = this.record(businessId);
    if (record.report?.status !== 'pending') throw failure(404, 'reportNotFound');
    const problem = reasonProblem(reason);
    if (problem) throw failure(400, problem);
    record.report = { ...record.report, status: 'rejected', rejectedReason: reason.trim() };
    this.audit('subscription.report_rejected', businessId, { reason: reason.trim() });
    return this.detail(businessId);
  }

  async listPlans(): Promise<Plan[]> {
    await this.delay();
    this.sync();
    return this.state.plans.map((plan) => this.planView(plan));
  }

  async savePlan(id: string | null, input: PlanInput): Promise<Plan> {
    await this.delay();
    const problem = Object.values(validatePlan(input))[0];
    if (problem) throw failure(400, problem);
    const name = input.name.trim();
    const current = id ? this.state.plans.find((plan) => plan.id === id) : undefined;
    if (id && !current) throw failure(404, 'planNotFound');
    if (this.state.plans.some((plan) => plan.id !== id && plan.name.toLowerCase() === name.toLowerCase())) {
      throw failure(409, 'planNameTaken');
    }
    // Exactly one default plan, and it is offered.
    if (current?.isDefault && !input.isDefault) throw failure(409, 'defaultPlanRequired');
    if (input.isDefault && !input.isActive) throw failure(409, 'defaultPlanInactive');
    if (input.isDefault) for (const plan of this.state.plans) plan.isDefault = false;
    const values = { ...input, name, description: input.description?.trim() || null };
    let saved: PlanRecord;
    if (current) {
      saved = Object.assign(current, values);
    } else {
      saved = { ...values, id: `plan-${this.state.plans.length + 1}`, createdAt: new Date(this.now()).toISOString() };
      this.state.plans.push(saved);
    }
    recordAdminAudit(this.actor, {
      action: current ? 'plan.updated' : 'plan.created',
      targetType: 'plan',
      targetId: saved.id,
      targetName: saved.name,
    });
    return this.planView(saved);
  }

  async billingSettings(): Promise<BillingSettings> {
    await this.delay();
    return { ...this.state.settings };
  }

  async saveBillingSettings(input: BillingSettingsInput): Promise<BillingSettings> {
    await this.delay();
    if (![input.bankName, input.accountNumber, input.accountHolder].every((value) => value.trim())) {
      throw failure(400, 'billingDetailsRequired');
    }
    const whatsapp = input.whatsapp?.trim() ? normalizeMobile(input.whatsapp) : null;
    if (input.whatsapp?.trim() && !whatsapp) throw failure(400, 'invalidMobileNumber');
    Object.assign(this.state.settings, {
      bankName: input.bankName.trim(),
      accountNumber: input.accountNumber.trim(),
      accountHolder: input.accountHolder.trim(),
      whatsapp,
      updatedAt: new Date(this.now()).toISOString(),
    });
    this.auditSettings();
    return { ...this.state.settings };
  }

  async uploadBillingQr(file: File): Promise<BillingSettings> {
    await this.delay();
    // The browser's preview URL stands in for the stored file.
    this.state.settings.qrImageUrl = URL.createObjectURL(file);
    this.state.settings.updatedAt = new Date(this.now()).toISOString();
    this.auditSettings();
    return { ...this.state.settings };
  }

  /** Records of new businesses, and the charges the daily job would have issued by now. */
  private sync(): void {
    const plan = this.state.plans.find((candidate) => candidate.isDefault)!;
    for (const business of this.businesses()) {
      if (!this.state.records.has(business.id)) this.state.records.set(business.id, newRecord(business, plan));
    }
    const now = this.now();
    for (const record of this.state.records.values()) {
      if (!needsInvoice(this.timeline(record), Boolean(this.pendingOf(record.businessId)), now)) continue;
      const recordPlan = this.plan(record.planId);
      const periodStart = periodEndOf(this.timeline(record));
      this.issue(record, recordPlan, {
        periods: 1,
        amount: recordPlan.price,
        periodStart,
        periodEnd: addMonths(periodStart, recordPlan.intervalMonths),
        // The job runs INVOICE_LEAD_DAYS before the period; a later read finds it already issued.
        issuedAt: minIso(addDays(periodStart, -INVOICE_LEAD_DAYS), new Date(now).toISOString()),
        dueAt: periodStart,
      });
    }
  }

  private issue(
    record: SubscriptionRecord,
    plan: PlanRecord,
    values: Partial<SubscriptionInvoice> & Pick<SubscriptionInvoice, 'periods' | 'amount' | 'periodStart' | 'periodEnd' | 'dueAt'>,
  ): SubscriptionInvoice {
    this.state.counter += 1;
    const invoice: SubscriptionInvoice = {
      id: `sub-invoice-${this.state.counter}`,
      number: invoiceNumber(this.state.counter),
      businessId: record.businessId,
      businessName: this.business(record.businessId)?.name ?? record.businessId,
      planName: plan.name,
      status: 'pending',
      issuedAt: new Date(this.now()).toISOString(),
      paidAt: null,
      method: null,
      reference: null,
      proofUrl: null,
      recordedBy: null,
      note: null,
      voidedAt: null,
      voidCause: null,
      voidReason: null,
      ...values,
    };
    this.state.invoices.push(invoice);
    return invoice;
  }

  private voidInvoiceRecord(invoice: SubscriptionInvoice, cause: VoidCause, reason: string | null): void {
    Object.assign(invoice, { status: 'void', voidedAt: new Date(this.now()).toISOString(), voidCause: cause, voidReason: reason });
  }

  private views(): Subscription[] {
    this.sync();
    return [...this.state.records.values()].map((record) => this.view(record));
  }

  private view(record: SubscriptionRecord): Subscription {
    const business = this.business(record.businessId);
    const plan = this.plan(record.planId);
    const timeline = this.timeline(record);
    const periodEnd = periodEndOf(timeline);
    const payments = this.invoicesOf(record.businessId).filter((invoice) => invoice.status === 'paid' && invoice.method !== 'courtesy');
    return {
      businessId: record.businessId,
      businessName: business?.name ?? record.businessId,
      businessSlug: business?.slug ?? '',
      ownerName: business?.ownerInvitation?.name ?? business?.owner.displayName ?? '',
      ownerPhone: business?.owner.phone ?? business?.ownerInvitation?.phone ?? null,
      plan: { id: plan.id, name: plan.name, price: plan.price, intervalMonths: plan.intervalMonths },
      status: statusAt(timeline, this.now()),
      startedAt: record.startedAt,
      trialEndsAt: record.trialEndsAt,
      paidThrough: timeline.paidThrough,
      periodEnd,
      graceEndsAt: addDays(periodEnd, GRACE_DAYS),
      pendingInvoice: this.pendingOf(record.businessId) ?? null,
      paymentReport: record.report,
      lastPaymentAt: payments.reduce<string | null>((latest, invoice) => (!latest || invoice.paidAt! > latest ? invoice.paidAt : latest), null),
      cancelledAt: record.cancelledAt,
      cancelReason: record.cancelReason,
    };
  }

  private detail(businessId: string): SubscriptionDetail {
    this.sync();
    const record = this.record(businessId);
    return structuredClone({
      ...this.view(record),
      invoices: this.invoicesOf(businessId).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt) || b.number.localeCompare(a.number)),
    });
  }

  private timeline(record: SubscriptionRecord) {
    const paidThrough = this.invoicesOf(record.businessId)
      .filter((invoice) => invoice.status === 'paid')
      .reduce<string | null>((latest, invoice) => (!latest || invoice.periodEnd > latest ? invoice.periodEnd : latest), null);
    return { trialEndsAt: record.trialEndsAt, paidThrough, cancelledAt: record.cancelledAt };
  }

  private invoicesOf(businessId: string): SubscriptionInvoice[] {
    return this.state.invoices.filter((invoice) => invoice.businessId === businessId);
  }

  private pendingOf(businessId: string): SubscriptionInvoice | undefined {
    return this.state.invoices.find((invoice) => invoice.businessId === businessId && invoice.status === 'pending');
  }

  private record(businessId: string): SubscriptionRecord {
    this.sync();
    const record = this.state.records.get(businessId);
    if (!record) throw failure(404, 'subscriptionNotFound');
    return record;
  }

  private plan(planId: string): PlanRecord {
    return this.state.plans.find((plan) => plan.id === planId) ?? this.state.plans[0]!;
  }

  private planView(plan: PlanRecord): Plan {
    const subscriberCount = [...this.state.records.values()].filter(
      (record) => record.planId === plan.id && !record.cancelledAt,
    ).length;
    return { ...plan, subscriberCount };
  }

  private business(businessId: string): AdminBusinessDetail | undefined {
    return this.businesses().find((business) => business.id === businessId);
  }

  private audit(
    action:
      | 'subscription.payment_recorded'
      | 'subscription.invoice_voided'
      | 'subscription.trial_extended'
      | 'subscription.courtesy_granted'
      | 'subscription.plan_changed'
      | 'subscription.cancelled'
      | 'subscription.resumed'
      | 'subscription.report_rejected',
    businessId: string,
    change: { from?: string; to?: string; reason?: string },
  ): void {
    recordAdminAudit(this.actor, {
      action,
      targetType: 'business',
      targetId: businessId,
      targetName: this.business(businessId)?.name ?? businessId,
      ...change,
    });
  }

  private auditSettings(): void {
    recordAdminAudit(this.actor, {
      action: 'billing.updated',
      targetType: 'plan',
      targetId: 'billing-settings',
      targetName: this.state.settings.accountHolder,
    });
  }
}

function sum(invoices: readonly SubscriptionInvoice[]): number {
  return Math.round(invoices.reduce((total, invoice) => total + invoice.amount, 0) * 100) / 100;
}

function minIso(a: string, b: string): string {
  return a < b ? a : b;
}
