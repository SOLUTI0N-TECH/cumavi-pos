import { BUSINESS_STATUSES, type BusinessStatus, type BusinessType, type Department } from '@cumavi-pos/api-client';

import type { AdminBusiness } from '@/features/businesses/domain/admin-business';
import type { AdminUser } from '@/features/users/domain/admin-user';

// Metrics of the platform for Inicio (proposed BP3 `GET /v1/admin/metrics`,
// `platform.metrics.view`). Aggregates only: never one business's sales one
// by one (PLA-R1). The demo computes them with this function.

export interface PlatformMetrics {
  businesses: { total: number; byStatus: Record<BusinessStatus, number>; new7d: number; new30d: number };
  /** Sign-ups per week (Monday, Bolivian date), oldest first, empty weeks included. */
  signups: { week: string; count: number }[];
  activity: {
    /** Active businesses with a sale in the last 7 / 30 days. */
    selling7d: number;
    selling30d: number;
    /** Active businesses where someone signed in during the last 7 days. */
    signedIn7d: number;
    active: number;
  };
  byType: { type: BusinessType; count: number }[];
  byDepartment: { department: Department; count: number }[];
  /** Last 30 days of every business, added up. */
  usage: { sales: { count: number; amount: number }; orders: { count: number; amount: number }; onlineStores: number };
  /** Businesses with the latest activity. */
  recent: { id: string; name: string; lastActivityAt: string }[];
  users: { total: number; active: number; new30d: number };
}

const DAY = 24 * 60 * 60 * 1000;
const BOLIVIA_OFFSET = 4 * 60 * 60 * 1000;

/** Monday of the Bolivian week of an instant, `YYYY-MM-DD`. */
export function weekOf(time: number): string {
  const local = new Date(time - BOLIVIA_OFFSET);
  const weekday = (local.getUTCDay() + 6) % 7;
  return new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate() - weekday)).toISOString().slice(0, 10);
}

function countBy<K extends string>(keys: readonly K[]): { key: K; count: number }[] {
  const counts = new Map<K, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return [...counts].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export function platformMetrics(
  businesses: readonly AdminBusiness[],
  users: readonly AdminUser[],
  { now, weeks = 12 }: { now: number; weeks?: number },
): PlatformMetrics {
  const within = (iso: string | null, days: number) => Boolean(iso && now - new Date(iso).getTime() <= days * DAY);
  const active = businesses.filter((business) => business.status === 'active');
  const byStatus = Object.fromEntries(
    BUSINESS_STATUSES.map((status) => [status, businesses.filter((business) => business.status === status).length]),
  ) as Record<BusinessStatus, number>;

  const lastWeek = weekOf(now);
  const series = Array.from({ length: weeks }, (_, index) =>
    new Date(Date.parse(`${lastWeek}T00:00:00Z`) - (weeks - 1 - index) * 7 * DAY).toISOString().slice(0, 10),
  );
  const perWeek = new Map(series.map((week) => [week, 0]));
  for (const business of businesses) {
    const week = weekOf(new Date(business.createdAt).getTime());
    if (perWeek.has(week)) perWeek.set(week, perWeek.get(week)! + 1);
  }

  const sum = (values: number[]) => Math.round(values.reduce((total, value) => total + value * 100, 0)) / 100;
  return {
    businesses: {
      total: businesses.length,
      byStatus,
      new7d: businesses.filter((business) => within(business.createdAt, 7)).length,
      new30d: businesses.filter((business) => within(business.createdAt, 30)).length,
    },
    signups: series.map((week) => ({ week, count: perWeek.get(week) ?? 0 })),
    activity: {
      selling7d: active.filter((business) => within(business.metrics.lastSaleAt, 7)).length,
      selling30d: active.filter((business) => business.metrics.sales30d.count > 0).length,
      signedIn7d: active.filter((business) => within(business.metrics.lastActivityAt, 7)).length,
      active: active.length,
    },
    byType: countBy(businesses.map((business) => business.type)).map(({ key, count }) => ({ type: key, count })),
    byDepartment: countBy(businesses.map((business) => business.department)).map(({ key, count }) => ({ department: key, count })),
    usage: {
      sales: {
        count: businesses.reduce((total, business) => total + business.metrics.sales30d.count, 0),
        amount: sum(businesses.map((business) => business.metrics.sales30d.amount)),
      },
      orders: {
        count: businesses.reduce((total, business) => total + business.metrics.orders30d.count, 0),
        amount: sum(businesses.map((business) => business.metrics.orders30d.amount)),
      },
      onlineStores: businesses.filter((business) => business.metrics.onlineStore).length,
    },
    recent: businesses
      .filter((business): business is AdminBusiness & { metrics: { lastActivityAt: string } } => Boolean(business.metrics.lastActivityAt))
      .sort((a, b) => b.metrics.lastActivityAt.localeCompare(a.metrics.lastActivityAt))
      .slice(0, 5)
      .map((business) => ({ id: business.id, name: business.name, lastActivityAt: business.metrics.lastActivityAt })),
    users: {
      total: users.length,
      active: users.filter((user) => user.isActive).length,
      new30d: users.filter((user) => within(user.createdAt, 30)).length,
    },
  };
}

export interface MetricsRepository {
  /** `GET /v1/admin/metrics?weeks` (BP3). */
  get(weeks: number): Promise<PlatformMetrics>;
}
