import { beforeEach, describe, expect, it } from 'vitest';

import { MockSubscriptionRepository, resetMockSubscriptions } from '../data/mock-subscription-repository';
import { bannerOf, daysUntil, reportAmount, reportProblem, type SubscriptionStatusInfo } from './subscription';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-10-28T15:00:00Z');
const noDelay = async () => {};
const iso = (time: number) => new Date(time).toISOString();

function info(overrides: Partial<SubscriptionStatusInfo>): SubscriptionStatusInfo {
  return {
    status: 'trialing',
    trialEndsAt: iso(NOW + 30 * DAY),
    periodEnd: iso(NOW + 30 * DAY),
    graceEndsAt: iso(NOW + 37 * DAY),
    readOnly: false,
    ...overrides,
  };
}

beforeEach(() => resetMockSubscriptions());

describe('subscription banner (N11, SUS-R3)', () => {
  it('warns the owner a week before the trial ends, and nobody else', () => {
    expect(bannerOf(info({}), NOW, true)).toBeNull();
    const ending = info({ trialEndsAt: iso(NOW + 5 * DAY) });
    expect(bannerOf(ending, NOW, true)).toBe('trialEnding');
    expect(bannerOf(ending, NOW, false)).toBeNull();
    expect(bannerOf(info({ status: 'past_due' }), NOW, true)).toBe('pastDue');
    expect(bannerOf(info({ status: 'cancelled', periodEnd: iso(NOW + 2 * DAY) }), NOW, true)).toBe('cancelledEnding');
  });

  it('tells every member when the business is read-only', () => {
    const expired = info({ status: 'expired', readOnly: true });
    expect(bannerOf(expired, NOW, true)).toBe('expired');
    expect(bannerOf(expired, NOW, false)).toBe('expired');
    expect(daysUntil(iso(NOW + DAY / 2), NOW)).toBe(1);
  });
});

describe('payment report (BN30)', () => {
  const photo = new File(['x'], 'pago.jpg', { type: 'image/jpeg' });

  it('needs a reference or the photo of the receipt', () => {
    const input = { periods: 1, method: 'qr' as const, reference: null, note: null, proof: null };
    expect(reportProblem(input)).toBe('referenceOrProofRequired');
    expect(reportProblem({ ...input, reference: 'QR-123' })).toBeNull();
    expect(reportProblem({ ...input, proof: photo })).toBeNull();
    expect(reportProblem({ ...input, proof: new File(['x'], 'pago.pdf', { type: 'application/pdf' }) })).toBe('invalidProofType');
    expect(reportProblem({ ...input, periods: 4, reference: 'QR-1' })).toBe('invalidPeriods');
  });

  it('keeps the price of the pending charge when it covers the same months', () => {
    const subscription = {
      plan: { name: 'Mensual', description: null, price: 120, intervalMonths: 1 },
      pendingInvoice: { periods: 1, amount: 100 } as never,
    };
    expect(reportAmount(subscription, 1)).toBe(100);
    expect(reportAmount(subscription, 3)).toBe(360);
  });

  it('shows the demo trial ending in a week and keeps one pending report', async () => {
    const repository = new MockSubscriptionRepository('business-illimani', 'Valeria Quispe', noDelay, () => NOW);
    const subscription = await repository.get();
    expect(subscription.status).toBe('trialing');
    expect(bannerOf(await repository.status(), NOW, true)).toBe('trialEnding');
    expect(subscription.pendingInvoice).toMatchObject({ amount: 100, dueAt: subscription.trialEndsAt });
    const reported = await repository.reportPayment({ periods: 3, method: 'bank_transfer', reference: 'TRF-77', note: null, proof: null });
    expect(reported.paymentReport).toMatchObject({ amount: 300, status: 'pending', reportedBy: 'Valeria Quispe' });
    await expect(repository.reportPayment({ periods: 1, method: 'qr', reference: 'QR-1', note: null, proof: null })).rejects.toMatchObject({
      code: 'paymentReportPending',
    });
    expect(await repository.status()).toMatchObject({ status: 'trialing', readOnly: false });
  });
});
