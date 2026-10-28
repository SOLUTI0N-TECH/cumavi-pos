import { beforeEach, describe, expect, it } from 'vitest';

import { mockAdminAuditLog, resetMockAdminAudit } from '@/features/audit/data/demo-audit';
import { demoBusinesses } from '@/features/businesses/data/demo-businesses';
import { MockBusinessesRepository } from '@/features/businesses/data/mock-businesses-repository';
import { demoUsers, MockUsersRepository } from '@/features/users/data/mock-users-repository';
import { platformMetrics, weekOf } from './platform-metrics';

const NOW = Date.parse('2026-10-15T16:00:00Z');
const noDelay = async () => {};
const ana = { id: 'admin-1', name: 'Ana Vargas' };

beforeEach(() => resetMockAdminAudit());

describe('platformMetrics (BP3)', () => {
  it('counts businesses per status, sign-ups per week and activity', () => {
    const metrics = platformMetrics(demoBusinesses(), demoUsers(), { now: NOW, weeks: 4 });
    expect(metrics.businesses.total).toBe(18);
    expect(metrics.businesses.byStatus).toMatchObject({ suspended: 2, closed: 1 });
    expect(metrics.signups).toHaveLength(4);
    expect(metrics.signups.at(-1)?.week).toBe('2026-10-12');
    expect(metrics.signups.reduce((sum, item) => sum + item.count, 0)).toBeLessThanOrEqual(18);
    expect(metrics.activity.selling30d).toBeLessThanOrEqual(metrics.activity.active);
    expect(metrics.usage.onlineStores).toBe(4);
    expect(metrics.byDepartment[0]!.count).toBeGreaterThanOrEqual(metrics.byDepartment.at(-1)!.count);
    expect(metrics.recent).toHaveLength(5);
  });

  it('starts weeks on Monday in Bolivia', () => {
    // 04:30 UTC on Monday is 00:30 Monday in La Paz; an hour earlier is still Sunday there.
    expect(weekOf(Date.parse('2026-10-12T04:30:00Z'))).toBe('2026-10-12');
    expect(weekOf(Date.parse('2026-10-12T03:30:00Z'))).toBe('2026-10-05');
  });
});

describe('platform actions go to the audit log (PLA-R3)', () => {
  it('logs suspending a business and closing the sessions of a user', async () => {
    const businesses = new MockBusinessesRepository(demoBusinesses(), noDelay, ana);
    await businesses.suspend('business-tornillo', 'Pagos con comprobantes falsos.');
    const users = new MockUsersRepository(demoUsers(), noDelay, ana);
    const before = await users.get('user-76543211');
    expect(before.activeSessions).toBeGreaterThan(0);
    await users.signOutAll('user-76543211', 'Pidió cerrar sesión en todos lados.');
    expect((await users.get('user-76543211')).activeSessions).toBe(0);
    expect(mockAdminAuditLog().slice(-2).map((entry) => [entry.action, entry.targetName, entry.actorName])).toEqual([
      ['business.suspended', 'Ferretería El Tornillo', 'Ana Vargas'],
      ['user.sessions_revoked', 'Carla Mamani', 'Ana Vargas'],
    ]);
  });

  it('filters businesses by type, department and activity, and sorts them', async () => {
    const businesses = new MockBusinessesRepository(demoBusinesses(), noDelay);
    const idle = await businesses.list({ activity: 'idle', page: 1, limit: 50 });
    expect(idle.items.every((business) => business.metrics.sales30d.count === 0)).toBe(true);
    const bySales = await businesses.list({ sort: 'sales', page: 1, limit: 50 });
    expect(bySales.items[0]!.metrics.sales30d.amount).toBeGreaterThanOrEqual(bySales.items[1]!.metrics.sales30d.amount);
    const santaCruz = await businesses.list({ department: 'santa_cruz', page: 1, limit: 50 });
    expect(santaCruz.items.every((business) => business.department === 'santa_cruz')).toBe(true);
  });
});
