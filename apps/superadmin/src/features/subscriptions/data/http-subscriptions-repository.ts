import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type {
  BillingSettings,
  BillingSettingsInput,
  InvoicePage,
  InvoiceQuery,
  PaymentInput,
  Plan,
  PlanInput,
  Subscription,
  SubscriptionDetail,
  SubscriptionQuery,
  SubscriptionsRepository,
  SubscriptionSummary,
} from '../domain/subscription';

/** Proposed BP8: `/v1/admin/plans`, `/subscriptions`, `/subscription-invoices` (panel-plataforma.md §7.4). */
export class HttpSubscriptionsRepository implements SubscriptionsRepository {
  constructor(private readonly api: ApiClient) {}

  list({ q, status, reported, endingSoon, page, limit }: SubscriptionQuery): Promise<Page<Subscription>> {
    return this.api.get<Page<Subscription>>('/admin/subscriptions', {
      query: { q, status, reported: reported || undefined, endingSoon: endingSoon || undefined, page, limit },
    });
  }

  get(businessId: string): Promise<SubscriptionDetail> {
    return this.api.get<SubscriptionDetail>(this.path(businessId));
  }

  summary(): Promise<SubscriptionSummary> {
    return this.api.get<SubscriptionSummary>('/admin/subscriptions/summary');
  }

  listInvoices({ q, status, page, limit }: InvoiceQuery): Promise<InvoicePage> {
    return this.api.get<InvoicePage>('/admin/subscription-invoices', { query: { q, status, page, limit } });
  }

  recordPayment(businessId: string, input: PaymentInput): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/payments`, input);
  }

  async voidInvoice(invoiceId: string, reason: string): Promise<void> {
    await this.api.post(`/admin/subscription-invoices/${encodeURIComponent(invoiceId)}/void`, { reason });
  }

  extendTrial(businessId: string, days: number, reason: string): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/extend-trial`, { days, reason });
  }

  grantCourtesy(businessId: string, periods: number, reason: string): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/courtesy`, { periods, reason });
  }

  changePlan(businessId: string, planId: string): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/plan`, { planId });
  }

  cancel(businessId: string, reason: string): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/cancel`, { reason });
  }

  resume(businessId: string): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/resume`, {});
  }

  rejectReport(businessId: string, reason: string): Promise<SubscriptionDetail> {
    return this.api.post<SubscriptionDetail>(`${this.path(businessId)}/payment-report/reject`, { reason });
  }

  listPlans(): Promise<Plan[]> {
    return this.api.get<Plan[]>('/admin/plans');
  }

  savePlan(id: string | null, input: PlanInput): Promise<Plan> {
    return id
      ? this.api.patch<Plan>(`/admin/plans/${encodeURIComponent(id)}`, input)
      : this.api.post<Plan>('/admin/plans', input);
  }

  billingSettings(): Promise<BillingSettings> {
    return this.api.get<BillingSettings>('/admin/billing-settings');
  }

  saveBillingSettings(input: BillingSettingsInput): Promise<BillingSettings> {
    return this.api.patch<BillingSettings>('/admin/billing-settings', input);
  }

  uploadBillingQr(file: File): Promise<BillingSettings> {
    const body = new FormData();
    body.append('file', file);
    return this.api.post<BillingSettings>('/admin/billing-settings/qr', body);
  }

  private path(businessId: string): string {
    return `/admin/subscriptions/${encodeURIComponent(businessId)}`;
  }
}
