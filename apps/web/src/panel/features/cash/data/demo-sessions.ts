import { boliviaTime, openedToday } from '@/panel/shared/mock-time';
import type { CashMovement } from '../domain/cash';

// Skeleton of the demo cash sessions: who opened which register and when,
// cash in and out, and how the count went. The demo sales are generated
// inside these sessions (features/sales/data/demo-sales.ts) and the session
// totals come from those sales, so Caja and Ventas always agree.

export interface SessionSkeleton {
  id: string;
  branchId: string;
  cashRegisterId: string;
  cashRegisterName: string;
  open: boolean;
  openedAt: string;
  openedBy: string;
  openingAmount: number;
  closedAt: string | null;
  closedBy: string | null;
  movements: CashMovement[];
  /** Counted − expected the cashier will get at closing. */
  miss: number;
  note: string | null;
  /** How busy the day was: about Bs `base × scale` of sales. */
  sales: number;
  seed: number;
}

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

const HISTORY_DAYS = 21;

const ILLIMANI_REGISTERS: RegisterSeed[] = [
  {
    id: 'register-c1-1',
    branchId: 'branch-c1',
    name: 'Caja 1',
    people: ['Carla Mamani', 'Valeria Quispe'],
    every: 1,
    openToday: [8, 30, 'Carla Mamani'],
    base: 1800,
  },
  { id: 'register-c1-2', branchId: 'branch-c1', name: 'Caja 2', people: ['Valeria Quispe'], every: 3, base: 900 },
  {
    id: 'register-c2-1',
    branchId: 'branch-c2',
    name: 'Caja 1',
    people: ['Jorge Choque'],
    every: 1,
    openToday: [10, 5, 'Jorge Choque'],
    base: 1100,
  },
];

const EXPENSES = ['Bolsas y papel de regalo', 'Pasajes del mensajero', 'Artículos de limpieza', 'Almuerzo del personal'];

/** Small deterministic generator, so the demo looks the same on every load. */
export function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export const money = (amount: number) => Math.round(amount * 2) / 2;

function skeleton(register: RegisterSeed, daysAgo: number, index: number): SessionSkeleton {
  const seed = daysAgo * 97 + index * 7919 + register.base;
  const next = random(seed);
  const open = daysAgo === 0;
  const person = open ? register.openToday![2] : register.people[Math.floor(next() * register.people.length)]!;
  const openedAt = open
    ? openedToday(register.openToday![0], register.openToday![1])
    : boliviaTime(9 + Math.floor(next() * 2), Math.floor(next() * 4) * 15, daysAgo);
  // Movements of an open session happen between its opening and now.
  const at = (hour: number) =>
    open
      ? new Date(new Date(openedAt).getTime() + (hour - 10) * 20 * 60 * 1000 + 60 * 60 * 1000).toISOString()
      : boliviaTime(hour, 20, daysAgo);

  const movements: CashMovement[] = [];
  if (next() < 0.25) {
    movements.push({
      id: `cash-movement-${register.id}-${daysAgo}-in`,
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
      id: `cash-movement-${register.id}-${daysAgo}-expense`,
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
      id: `cash-movement-${register.id}-${daysAgo}-withdrawal`,
      type: 'out',
      amount: 300,
      reason: 'withdrawal',
      description: 'Retiro para depósito en el banco',
      photoUrl: null,
      userName: 'Valeria Quispe',
      createdAt: at(17),
    });
  }
  // Most closings are exact; some miss a little change, a few miss more.
  const roll = next();
  const miss = open ? 0 : roll < 0.7 ? 0 : roll < 0.9 ? money((next() - 0.6) * 20) : -money(30 + next() * 60);
  return {
    id: `cash-session-${register.id}-${open ? 'today' : daysAgo}`,
    branchId: register.branchId,
    cashRegisterId: register.id,
    cashRegisterName: register.name,
    open,
    openedAt,
    openedBy: person,
    openingAmount: 200,
    closedAt: open ? null : boliviaTime(19 + Math.floor(next() * 2), Math.floor(next() * 4) * 15, daysAgo),
    closedBy: open ? null : next() < 0.8 ? person : 'Valeria Quispe',
    movements,
    miss,
    note: miss < -20 ? 'Se revisará con el cajero' : null,
    sales: Math.round(register.base * (open ? 0.35 : 0.6 + next() * 0.9)),
    seed,
  };
}

const cache = new Map<string, SessionSkeleton[]>();

/** Every demo session of a business, oldest first. */
export function demoSessionSkeletons(businessId: string): SessionSkeleton[] {
  let sessions = cache.get(businessId);
  if (!sessions) {
    sessions =
      businessId === 'business-illimani'
        ? ILLIMANI_REGISTERS.flatMap((register, index) =>
            Array.from({ length: HISTORY_DAYS + 1 }, (_, daysAgo) => daysAgo)
              .filter((daysAgo) => (daysAgo === 0 ? Boolean(register.openToday) : daysAgo % register.every === 0))
              .map((daysAgo) => skeleton(register, daysAgo, index)),
          ).sort((a, b) => a.openedAt.localeCompare(b.openedAt))
        : [];
    cache.set(businessId, sessions);
  }
  return sessions;
}
