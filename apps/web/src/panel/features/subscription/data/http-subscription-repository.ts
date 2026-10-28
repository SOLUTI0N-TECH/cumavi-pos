import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  BusinessSubscription,
  PaymentReportInput,
  SubscriptionRepository,
  SubscriptionStatusInfo,
} from '../domain/subscription';

/** Proposed BN10 (`GET /v1/business/subscription`, `/status`) and BN30 (payment reports). */
export class HttpSubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly api: ApiClient) {}

  status(): Promise<SubscriptionStatusInfo> {
    return this.api.get<SubscriptionStatusInfo>('/business/subscription/status');
  }

  get(): Promise<BusinessSubscription> {
    return this.api.get<BusinessSubscription>('/business/subscription');
  }

  reportPayment(input: PaymentReportInput): Promise<BusinessSubscription> {
    const body = new FormData();
    body.append('periods', String(input.periods));
    body.append('method', input.method);
    if (input.reference) body.append('reference', input.reference);
    if (input.note) body.append('note', input.note);
    if (input.proof) body.append('proof', input.proof);
    return this.api.post<BusinessSubscription>('/business/subscription/payment-reports', body);
  }
}
