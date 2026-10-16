import { ApiError } from '@cumavi-pos/api-client';

import { mockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import type { PaymentMethod } from '@/panel/features/payment-methods/domain/payment-method';
import { mockDelay } from '@/panel/shared/mock-delay';
import { boliviaDate, boliviaTime } from '@/panel/shared/mock-time';
import {
  type CashMovement,
  type CashRepository,
  type CashSession,
  type CashSessionPage,
  type CashSessionQuery,
  type CashSummary,
  differenceOf,
  expectedCash,
  type MethodTotal,
} from '../domain/cash';

// Demo cash sessions: three weeks of closed sessions per register and the
// sessions open today (the same ones Configuración → Sucursales shows), with
// totals that follow CAJ-R4 and CAJ-R6.

interface StoredSession extends CashSession {
  movements: CashMovement[];
}

const states = new Map<string, StoredSession[]>();
const HISTORY_DAYS = 21;

interface RegisterSeed {
  id: string;
  branchId: string;
  name: string;
  people: string[];
  /** Opens one day out of `every`. */
  every: number;
  /** Open right now: [hour, minute, person]. */
  openToday?: [number, number, string];
  base: number;
}

const ILLIMANI_REGISTERS: RegisterSeed[] = [
  { id: 'register-c1-1', branchId: 'branch-c1', name: 'Caja 1', people: ['Carla Mamani', 'Valeria Quispe'], every: 1, openToday: [8, 30, 'Carla Mamani'], base: 1800 },
  { id: 'register-c1-2', branchId: 'branch-c1', name: 'Caja 2', people: ['Valeria Quispe'], every: 3, base: 900 },
  { id: 'register-c2-1', branchId: 'branch-c2', name: 'Caja 1', people: ['Jorge Choque'], every: 1, openToday: [10, 5, 'Jorge Choque'], base: 1100 },
];

const EXPENSES = ['Bolsas y papel de regalo', 'Pasajes del mensajero', 'Artículos de limpieza', 'Almuerzo del personal'];

/** Small deterministic generator, so the demo looks the same on every load. */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const money = (amount: number) => Math.round(amount * 2) / 2;

function totals(methods: PaymentMethod[], amounts: Map<string, { amount: number; count: number }>): MethodTotal[] {
  return methods
    .filter((method) => (amounts.get(method.id)?.amount ?? 0) > 0)
    .map((method) => ({
      methodId: method.id,
      name: method.name,
      type: method.type,
      isCash: method.isCash,
      amount: money(amounts.get(method.id)!.amount),
      count: amounts.get(method.id)!.count,
    }));
}

function seedSession(
  register: RegisterSeed,
  methods: PaymentMethod[],
  daysAgo: number,
  index: number,
): StoredSession {
  const next = random(daysAgo * 97 + index * 7919 + register.base);
  const open = daysAgo === 0;
  const person = open ? register.openToday![2] : register.people[Math.floor(next() * register.people.length)]!;
  const openedAt = open
    ? boliviaTime(register.openToday![0], register.openToday![1])
    : boliviaTime(9 + Math.floor(next() * 2), Math.floor(next() * 4) * 15, daysAgo);
  // Today's sessions carry only the morning's sales.
  const scale = open ? 0.35 : 0.6 + next() * 0.9;
  const share: Record<string, number> = { cash: 0.55, qr: 0.3, card: 0.1, bank_transfer: 0.05 };
  const amounts = new Map<string, { amount: number; count: number }>();
  for (const method of methods.filter((candidate) => candidate.isActive)) {
    const amount = money(register.base * scale * (share[method.type] ?? 0) * (0.7 + next() * 0.6));
    if (amount > 0) amounts.set(method.id, { amount, count: Math.max(1, Math.round(amount / 140)) });
  }
  const salesByMethod = totals(methods, amounts);
  const cashMethod = methods.find((method) => method.isCash)!;
  const refund = !open && next() < 0.15 ? money(60 + next() * 120) : 0;
  const refundsByMethod = refund
    ? [{ methodId: cashMethod.id, name: cashMethod.name, type: cashMethod.type, isCash: true, amount: refund, count: 1 }]
    : [];

  const movements: CashMovement[] = [];
  const at = (hour: number) => (open ? boliviaTime(Math.min(hour, 11), 40) : boliviaTime(hour, 20, daysAgo));
  if (next() < 0.25) {
    movements.push({
      id: `cash-movement-${daysAgo}-${index}-in`,
      type: 'in',
      amount: 100,
      reason: 'change_fund',
      description: 'Cambio en monedas',
      photoUrl: null,
      userName: person,
      createdAt: at(11),
    });
  }
  if (next() < 0.5) {
    movements.push({
      id: `cash-movement-${daysAgo}-${index}-expense`,
      type: 'out',
      amount: money(15 + next() * 50),
      reason: 'expense',
      description: EXPENSES[Math.floor(next() * EXPENSES.length)]!,
      photoUrl: null,
      userName: person,
      createdAt: at(13),
    });
  }
  if (!open && next() < 0.3) {
    movements.push({
      id: `cash-movement-${daysAgo}-${index}-withdrawal`,
      type: 'out',
      amount: 500,
      reason: 'withdrawal',
      description: 'Retiro para depósito en el banco',
      photoUrl: null,
      userName: 'Valeria Quispe',
      createdAt: at(17),
    });
  }
  const cashIn = movements.filter((movement) => movement.type === 'in').reduce((sum, movement) => sum + movement.amount, 0);
  const cashOut = movements.filter((movement) => movement.type === 'out').reduce((sum, movement) => sum + movement.amount, 0);
  const openingAmount = 200;
  const summary: CashSummary = {
    sales: {
      count: salesByMethod.reduce((sum, total) => sum + total.count, 0),
      total: money(salesByMethod.reduce((sum, total) => sum + total.amount, 0)),
      byMethod: salesByMethod,
    },
    refunds: { count: refundsByMethod.length, total: refund, byMethod: refundsByMethod },
    cashIn,
    cashOut,
  };
  const expected = expectedCash(openingAmount, summary);
  summary.expectedAmount = expected;

  if (open) {
    return {
      id: `cash-session-${register.id}-today`,
      branchId: register.branchId,
      cashRegisterId: register.id,
      cashRegisterName: register.name,
      status: 'open',
      openedAt,
      openedBy: person,
      openingAmount,
      closedAt: null,
      closedBy: null,
      countedAmount: null,
      expectedAmount: expected,
      difference: null,
      note: null,
      summary,
      movements,
    };
  }
  // Most closings are exact; some miss a little change, a few miss more.
  const roll = next();
  const miss = roll < 0.7 ? 0 : roll < 0.9 ? money((next() - 0.6) * 20) : -money(30 + next() * 60);
  const counted = money(expected + miss);
  return {
    id: `cash-session-${register.id}-${daysAgo}`,
    branchId: register.branchId,
    cashRegisterId: register.id,
    cashRegisterName: register.name,
    status: 'closed',
    openedAt,
    openedBy: person,
    openingAmount,
    closedAt: boliviaTime(19 + Math.floor(next() * 2), Math.floor(next() * 4) * 15, daysAgo),
    closedBy: next() < 0.8 ? person : 'Valeria Quispe',
    countedAmount: counted,
    expectedAmount: expected,
    difference: differenceOf(counted, expected),
    note: miss < -20 ? 'Se revisará con el cajero' : null,
    summary,
    movements,
  };
}

function stateOf(businessId: string): StoredSession[] {
  let state = states.get(businessId);
  if (!state) {
    const methods = mockPaymentMethods(businessId);
    state =
      businessId === 'business-illimani'
        ? ILLIMANI_REGISTERS.flatMap((register, index) =>
            Array.from({ length: HISTORY_DAYS + 1 }, (_, daysAgo) => daysAgo)
              .filter((daysAgo) => (daysAgo === 0 ? Boolean(register.openToday) : daysAgo % register.every === 0))
              .map((daysAgo) => seedSession(register, methods, daysAgo, index)),
          )
        : [];
    states.set(businessId, state);
  }
  return state;
}

export function resetMockCash(businessId: string): void {
  states.delete(businessId);
}

function strip(stored: StoredSession): CashSession {
  const session: Partial<StoredSession> = { ...stored, summary: structuredClone(stored.summary) };
  delete session.movements;
  return session as CashSession;
}

export class MockCashRepository implements CashRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async listSessions(query: CashSessionQuery): Promise<CashSessionPage> {
    await this.delay();
    const matching = this.ofBranch()
      .filter((session) => !query.status || session.status === query.status)
      .filter((session) => !query.registerId || session.cashRegisterId === query.registerId)
      .filter((session) => !query.from || boliviaDate(session.openedAt) >= query.from)
      .filter((session) => !query.to || boliviaDate(session.openedAt) <= query.to)
      .filter((session) => !query.withDifference || (session.difference ?? 0) !== 0)
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
    const start = Number(query.cursor ?? 0) || 0;
    const next = start + query.limit;
    return {
      items: matching.slice(start, next).map(strip),
      nextCursor: next < matching.length ? String(next) : null,
    };
  }

  async listOpen(): Promise<CashSession[]> {
    await this.delay();
    return this.ofBranch()
      .filter((session) => session.status === 'open')
      .sort((a, b) => a.cashRegisterName.localeCompare(b.cashRegisterName, 'es'))
      .map(strip);
  }

  async getSession(id: string): Promise<CashSession> {
    await this.delay();
    return strip(this.find(id));
  }

  async listMovements(sessionId: string): Promise<CashMovement[]> {
    await this.delay();
    return this.find(sessionId).movements.map((movement) => ({ ...movement }));
  }

  private ofBranch(): StoredSession[] {
    return stateOf(this.businessId).filter((session) => session.branchId === this.branchId);
  }

  private find(id: string): StoredSession {
    const found = stateOf(this.businessId).find((session) => session.id === id);
    if (!found) throw new ApiError({ status: 404, code: 'cashSessionNotFound', message: 'cashSessionNotFound' });
    return found;
  }
}
