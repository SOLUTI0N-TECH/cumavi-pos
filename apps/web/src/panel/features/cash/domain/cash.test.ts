import { beforeEach, describe, expect, it } from 'vitest';

import {
  MockPaymentMethodsRepository,
  resetMockPaymentMethods,
} from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { canDeactivate, paymentMethodNameProblem, type PaymentMethod } from '@/panel/features/payment-methods/domain/payment-method';
import { resetMockSales } from '@/panel/features/sales/data/demo-sales';
import { MockCashRepository } from '../data/mock-cash-repository';
import { differenceLevel, differenceOf, expectedCash, type MethodTotal } from './cash';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};

const total = (methodId: string, isCash: boolean, amount: number): MethodTotal => ({
  methodId,
  name: methodId,
  type: isCash ? 'cash' : 'qr',
  isCash,
  amount,
  count: 1,
});

describe('cash rules', () => {
  it('computes the expected cash like caja.md §15 (CAJ-R4)', () => {
    // Bs 200 opening, Bs 150 cash sale, Bs 80 QR sale, Bs 50 out, Bs 30 cash refund → Bs 270.
    const expected = expectedCash(200, {
      sales: { count: 2, total: 230, byMethod: [total('cash', true, 150), total('qr', false, 80)] },
      refunds: { count: 1, total: 30, byMethod: [total('cash', true, 30)] },
      cashIn: 0,
      cashOut: 50,
    });
    expect(expected).toBe(270);
    expect(differenceOf(265.5, expected)).toBe(-4.5);
  });

  it('grades differences', () => {
    expect(differenceLevel(0)).toBe('exact');
    expect(differenceLevel(-4.5)).toBe('small');
    expect(differenceLevel(35)).toBe('large');
  });
});

describe('payment method rules', () => {
  const method = (id: string, name: string, isActive = true) => ({ id, name, isActive }) as PaymentMethod;

  it('rejects repeated names ignoring accents and keeps one active method (PAG-R2, PAG-R3)', () => {
    const methods = [method('a', 'Tarjeta Débito'), method('b', 'QR', false)];
    expect(paymentMethodNameProblem(methods, 'tarjeta debito')).toBe('paymentMethodNameTaken');
    expect(paymentMethodNameProblem(methods, 'tarjeta debito', 'a')).toBeNull();
    expect(paymentMethodNameProblem(methods, ' X ')).toBe('paymentMethodNameInvalid');
    expect(canDeactivate(methods, 'a')).toBe(false);
  });
});

describe('mock repositories', () => {
  beforeEach(() => {
    resetMockPaymentMethods(BUSINESS);
    resetMockSales(BUSINESS);
  });

  it('never leaves the business without an active method and has a single cash method', async () => {
    const repository = new MockPaymentMethodsRepository(BUSINESS, noDelay);
    const methods = await repository.list(true);
    expect(methods.filter((candidate) => candidate.type === 'cash')).toHaveLength(1);
    await expect(repository.create({ name: 'Caja chica', type: 'cash', showOnline: false, requiresReference: false, details: null })).rejects.toMatchObject({ code: 'cashMethodExists' });
    for (const candidate of methods.filter((item) => item.isActive).slice(1)) {
      await repository.update(candidate.id, { isActive: false });
    }
    await expect(repository.update(methods[0]!.id, { isActive: false })).rejects.toMatchObject({
      code: 'paymentMethodRequired',
    });
  });

  it('seeds sessions whose expected cash and difference add up (CAJ-R4, CAJ-R6)', async () => {
    const repository = new MockCashRepository(BUSINESS, 'branch-c1', noDelay);
    const open = await repository.listOpen();
    expect(open.map((session) => session.cashRegisterName)).toEqual(['Caja 1']);
    const { items } = await repository.listSessions({ status: 'closed', limit: 100 });
    expect(items.length).toBeGreaterThan(20);
    for (const session of items) {
      expect(session.expectedAmount).toBe(expectedCash(session.openingAmount, session.summary));
      expect(session.difference).toBe(differenceOf(session.countedAmount!, session.expectedAmount!));
    }
    const withDifference = await repository.listSessions({ withDifference: true, limit: 100 });
    expect(withDifference.items.every((session) => session.difference !== 0)).toBe(true);
  });
});
