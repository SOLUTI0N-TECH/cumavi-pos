import { beforeEach, describe, expect, it } from 'vitest';

import { mockAdminAuditLog, resetMockAdminAudit } from '@/features/audit/data/demo-audit';
import { demoBusinesses } from '@/features/businesses/data/demo-businesses';
import { MockBusinessesRepository } from '@/features/businesses/data/mock-businesses-repository';
import type { AdminBusinessDetail } from '@/features/businesses/domain/admin-business';
import { registrationInput, withName, withType, emptyRegistration } from '@/features/businesses/domain/registration';
import { demoSubscriptionsState } from '../data/demo-subscriptions';
import { MockSubscriptionsRepository } from '../data/mock-subscriptions-repository';
import {
  addDays,
  addMonths,
  daysUntil,
  monthlyRevenue,
  needsInvoice,
  nextPeriodStart,
  paidAtFromDate,
  paymentProblem,
  startOfBoliviaMonth,
  statusAt,
  validatePlan,
} from './subscription';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-10-27T15:00:00Z');
const noDelay = async () => {};
const ana = { id: 'admin-1', name: 'Ana Vargas' };
const iso = (time: number) => new Date(time).toISOString();

beforeEach(() => resetMockAdminAudit());

describe('subscription dates (SUS-R3, SUS-R6, SUS-R7)', () => {
  const trialEndsAt = '2026-11-10T12:00:00Z';

  it('adds months keeping the day, or the last day of a shorter month', () => {
    expect(addMonths('2026-01-31T12:00:00Z', 1)).toBe('2026-02-28T12:00:00.000Z');
    expect(addMonths('2026-10-15T12:00:00Z', 3)).toBe('2027-01-15T12:00:00.000Z');
    expect(daysUntil('2026-10-30T15:00:00Z', NOW)).toBe(3);
  });

  it('goes from trial to active, past due during the grace days and expired after them', () => {
    const unpaid = { trialEndsAt, paidThrough: null, cancelledAt: null };
    expect(statusAt(unpaid, Date.parse(trialEndsAt) - DAY)).toBe('trialing');
    expect(statusAt(unpaid, Date.parse(trialEndsAt) + 2 * DAY)).toBe('past_due');
    expect(statusAt(unpaid, Date.parse(trialEndsAt) + 8 * DAY)).toBe('expired');
    const paid = { trialEndsAt, paidThrough: addMonths(trialEndsAt, 1), cancelledAt: null };
    // Paid in advance: still a trial until it ends, then active.
    expect(statusAt(paid, Date.parse(trialEndsAt) - DAY)).toBe('trialing');
    expect(statusAt(paid, Date.parse(trialEndsAt) + DAY)).toBe('active');
    expect(statusAt({ ...paid, cancelledAt: trialEndsAt }, NOW)).toBe('cancelled');
  });

  it('continues where the paid time ends, unless the business already expired', () => {
    const timeline = { trialEndsAt, paidThrough: null };
    expect(nextPeriodStart(timeline, Date.parse(trialEndsAt) + 3 * DAY)).toBe(trialEndsAt);
    const late = Date.parse(trialEndsAt) + 20 * DAY;
    expect(nextPeriodStart(timeline, late)).toBe(iso(late));
  });

  it('issues the next charge seven days before the period', () => {
    const timeline = { trialEndsAt, paidThrough: null, cancelledAt: null };
    expect(needsInvoice(timeline, false, Date.parse(trialEndsAt) - 8 * DAY)).toBe(false);
    expect(needsInvoice(timeline, false, Date.parse(trialEndsAt) - 6 * DAY)).toBe(true);
    expect(needsInvoice(timeline, true, Date.parse(trialEndsAt))).toBe(false);
    expect(needsInvoice({ ...timeline, cancelledAt: trialEndsAt }, false, Date.parse(trialEndsAt))).toBe(false);
  });

  it('counts the monthly revenue of who pays', () => {
    const plan = { id: 'p', name: 'Mensual', price: 100, intervalMonths: 1 };
    const yearly = { ...plan, price: 1_000, intervalMonths: 12 };
    expect(
      monthlyRevenue([
        { status: 'active', plan },
        { status: 'past_due', plan: yearly },
        { status: 'trialing', plan },
        { status: 'expired', plan },
      ]),
    ).toBe(183.33);
  });

  it('reads dates in Bolivia', () => {
    expect(startOfBoliviaMonth(Date.parse('2026-11-01T02:00:00Z'))).toBe('2026-10-01T04:00:00.000Z');
    expect(paidAtFromDate('2026-10-27', NOW)).toBe(iso(NOW));
    expect(paidAtFromDate('2026-10-20', NOW)).toBe('2026-10-20T16:00:00.000Z');
  });

  it('validates plans and payments with the backend codes', () => {
    expect(validatePlan({ name: 'Me', description: null, price: 0, intervalMonths: 2, trialDays: -1, isDefault: false, isActive: true })).toEqual({
      name: 'planNameRequired',
      price: 'invalidPrice',
      intervalMonths: 'invalidInterval',
      trialDays: 'invalidTrialDays',
    });
    expect(validatePlan({ name: 'Anual', description: null, price: 1_000, intervalMonths: 12, trialDays: 90, isDefault: false, isActive: true })).toEqual({});
    const payment = { periods: 1, method: 'qr' as const, reference: null, paidAt: iso(NOW), reportId: null };
    expect(paymentProblem(payment, NOW)).toBeNull();
    expect(paymentProblem({ ...payment, periods: 5 }, NOW)).toBe('invalidPeriods');
    expect(paymentProblem({ ...payment, paidAt: addDays(iso(NOW), 2) }, NOW)).toBe('paidAtInFuture');
  });
});

describe('subscriptions demo (BP8)', () => {
  function setup(now = Date.now()) {
    const businesses: AdminBusinessDetail[] = demoBusinesses(now);
    const repository = new MockSubscriptionsRepository(demoSubscriptionsState(businesses, now), () => businesses, noDelay, ana, () => now);
    return { businesses, repository };
  }

  it('gives every business a subscription and shows each status of the pilot', async () => {
    const { repository, businesses } = setup();
    const all = await repository.list({ page: 1, limit: 50 });
    expect(all.total).toBe(businesses.length);
    const status = (id: string) => all.items.find((item) => item.businessId === id)?.status;
    expect(status('business-illimani')).toBe('trialing');
    expect(status('business-dona-lucia')).toBe('active');
    expect(status('business-celulares-express')).toBe('past_due');
    expect(status('business-carmencita')).toBe('expired');
    expect(status('business-don-pepe')).toBe('cancelled');
    expect((await repository.list({ reported: true, page: 1, limit: 10 })).items.map((item) => item.businessId)).toEqual(['business-san-roque']);
    expect((await repository.list({ endingSoon: true, page: 1, limit: 10 })).items.map((item) => item.businessId)).toContain('business-frutos-del-valle');
    const summary = await repository.summary();
    expect(summary.mrr).toBe(300);
    expect(summary.pendingReports).toBe(1);
    expect(summary.overdue.count).toBe(2);
  });

  it('issues the pending charge before the period and pays it, continuing the paid time', async () => {
    const { repository } = setup(NOW);
    const before = await repository.get('business-celulares-express');
    expect(before.pendingInvoice).toMatchObject({ amount: 100, periods: 1, dueAt: before.trialEndsAt });
    const paid = await repository.recordPayment('business-celulares-express', {
      periods: 1,
      method: 'qr',
      reference: 'QR-1',
      paidAt: iso(NOW),
      reportId: null,
    });
    expect(paid.status).toBe('active');
    expect(paid.pendingInvoice).toBeNull();
    expect(paid.paidThrough).toBe(addMonths(before.trialEndsAt, 1));
    expect(paid.invoices[0]).toMatchObject({ number: before.pendingInvoice!.number, status: 'paid', recordedBy: 'Ana Vargas' });
    expect(mockAdminAuditLog().at(-1)).toMatchObject({ action: 'subscription.payment_recorded', to: before.pendingInvoice!.number });
  });

  it('replaces the pending charge when several periods are paid, and restarts an expired business on the payment day', async () => {
    const { repository } = setup(NOW);
    const paid = await repository.recordPayment('business-carmencita', { periods: 3, method: 'cash', reference: null, paidAt: iso(NOW), reportId: null });
    expect(paid.status).toBe('active');
    expect(paid.invoices.find((invoice) => invoice.status === 'void')).toMatchObject({ voidCause: 'replaced' });
    expect(paid.invoices.find((invoice) => invoice.status === 'paid')).toMatchObject({ amount: 300, periodStart: iso(NOW) });
  });

  it('confirms or rejects the payment a business reported', async () => {
    const { repository } = setup(NOW);
    const subscription = await repository.get('business-san-roque');
    const report = subscription.paymentReport!;
    await expect(repository.rejectReport('business-san-roque', 'corto')).rejects.toMatchObject({ code: 'reasonRequired' });
    const confirmed = await repository.recordPayment('business-san-roque', {
      periods: report.periods,
      method: report.method,
      reference: report.reference,
      paidAt: iso(NOW),
      reportId: report.id,
    });
    expect(confirmed.paymentReport).toBeNull();
    expect(confirmed.pendingInvoice).toBeNull();
    await expect(repository.rejectReport('business-san-roque', 'No llegó el depósito al banco')).rejects.toMatchObject({ code: 'reportNotFound' });
  });

  it('extends a trial that was not paid and gives courtesy periods as charges of Bs 0', async () => {
    const { repository } = setup(NOW);
    await expect(repository.extendTrial('business-tornillo', 15, 'Pidió más tiempo para probar')).rejects.toMatchObject({ code: 'trialAlreadyPaid' });
    const before = await repository.get('business-frutos-del-valle');
    const extended = await repository.extendTrial('business-frutos-del-valle', 15, 'Pidió más tiempo para probar');
    expect(extended.trialEndsAt).toBe(addDays(before.trialEndsAt, 15));
    expect(extended.invoices.some((invoice) => invoice.voidCause === 'trial_extended')).toBe(true);
    const courtesy = await repository.grantCourtesy('business-dona-lucia', 1, 'Compensación por la caída del 20/10');
    expect(courtesy.invoices[0]).toMatchObject({ amount: 0, method: 'courtesy', note: 'Compensación por la caída del 20/10' });
  });

  it('voids a pending charge and issues it again; cancels and resumes', async () => {
    const { repository } = setup(NOW);
    const pending = (await repository.get('business-celulares-express')).pendingInvoice!;
    await repository.voidInvoice(pending.id, 'El monto estaba mal cargado');
    const reissued = await repository.get('business-celulares-express');
    const voided = await repository.listInvoices({ status: 'void', page: 1, limit: 10 });
    expect(voided.totalAmount).toBe(100);
    const all = await repository.listInvoices({ page: 1, limit: 50 });
    expect(all.totalAmount).toBe(all.items.filter((invoice) => invoice.status !== 'void').reduce((total, invoice) => total + invoice.amount, 0));
    expect(reissued.pendingInvoice!.number).not.toBe(pending.number);
    await expect(repository.voidInvoice(pending.id, 'El monto estaba mal cargado')).rejects.toMatchObject({ code: 'invoiceNotPending' });
    const cancelled = await repository.cancel('business-celulares-express', 'El dueño cerró la tienda');
    expect(cancelled).toMatchObject({ status: 'cancelled', pendingInvoice: null });
    await expect(repository.recordPayment('business-celulares-express', { periods: 1, method: 'qr', reference: null, paidAt: iso(NOW), reportId: null })).rejects.toMatchObject({
      code: 'subscriptionCancelled',
    });
    expect((await repository.resume('business-celulares-express')).status).toBe('past_due');
  });

  it('keeps one default plan and starts new registrations on its trial (SUS-R1)', async () => {
    const { repository, businesses } = setup(NOW);
    const [monthly] = await repository.listPlans();
    await expect(repository.savePlan(monthly!.id, { ...monthly!, isDefault: false })).rejects.toMatchObject({ code: 'defaultPlanRequired' });
    const yearly = await repository.savePlan(null, { name: 'Anual', description: null, price: 1_000, intervalMonths: 12, trialDays: 30, isDefault: false, isActive: true });
    expect(yearly.subscriberCount).toBe(0);
    expect((await repository.changePlan('business-illimani', yearly.id)).plan.name).toBe('Anual');

    const registrations = new MockBusinessesRepository(businesses, noDelay, ana);
    const created = await registrations.create(
      registrationInput({ ...withType(withName(emptyRegistration(), 'Farmacia Santa Rita'), 'other'), department: 'la_paz', city: 'El Alto', ownerPhone: '71234567', ownerName: 'Rita Mamani' }),
    );
    const subscription = await repository.get(created.id);
    expect(subscription).toMatchObject({ status: 'trialing', plan: { name: 'Mensual' } });
    expect(daysUntil(subscription.trialEndsAt, Date.parse(created.createdAt))).toBe(90);
  });
});
