import { ApiError, type Page } from '@cumavi-pos/api-client';

import { recordAdminAudit } from '@/features/audit/data/demo-audit';
import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { matchesSearch, mockDelay } from '@/shared/search';
import { pilotOwners } from '@/features/businesses/data/demo-businesses';
import type { AdminUser, AdminUserDetail, AdminUserDevice, UserQuery, UsersRepository } from '../domain/admin-user';

const ILLIMANI = { businessId: 'business-illimani', businessName: 'Illimani Store' };

/** Demo accounts: business owners, the business panel's demo staff and the Cumavi team. */
export function demoUsers(): AdminUser[] {
  return [
    {
      id: 'user-76543210',
      displayName: 'Valeria Quispe',
      phone: '+59176543210',
      email: 'valeria@illimani.test',
      isActive: true,
      signInMethods: ['phone', 'google.com'],
      memberships: [
        { ...ILLIMANI, roleName: 'Administrador', isOwner: true },
        { businessId: 'business-patitas', businessName: 'Veterinaria Patitas', roleName: 'Administrador', isOwner: true },
      ],
      createdAt: '2026-09-25T14:05:00Z',
      lastLoginAt: '2026-10-14T21:40:00Z',
    },
    {
      id: 'user-76543211',
      displayName: 'Carla Mamani',
      phone: '+59176543211',
      email: null,
      isActive: true,
      signInMethods: ['phone'],
      memberships: [{ ...ILLIMANI, roleName: 'Encargado de sucursal', isOwner: false }],
      createdAt: '2026-09-26T10:00:00Z',
      lastLoginAt: '2026-10-14T18:22:00Z',
    },
    {
      id: 'user-76543212',
      displayName: 'Jorge Choque',
      phone: '+59176543212',
      email: null,
      isActive: true,
      signInMethods: ['phone'],
      memberships: [{ ...ILLIMANI, roleName: 'Cajero / Vendedor', isOwner: false }],
      createdAt: '2026-09-26T10:05:00Z',
      lastLoginAt: '2026-10-14T20:58:00Z',
    },
    {
      id: 'user-76543213',
      displayName: 'Rosa Condori',
      phone: '+59176543213',
      email: null,
      isActive: true,
      signInMethods: ['phone'],
      memberships: [{ ...ILLIMANI, roleName: 'Almacén', isOwner: false }],
      createdAt: '2026-09-26T10:10:00Z',
      lastLoginAt: '2026-10-13T16:40:00Z',
    },
    {
      id: 'user-70011223',
      displayName: 'Marco Antonio Rojas',
      phone: '+59170011223',
      email: null,
      isActive: true,
      signInMethods: ['phone'],
      memberships: [
        { businessId: 'business-tornillo', businessName: 'Ferretería El Tornillo', roleName: 'Administrador', isOwner: true },
      ],
      createdAt: '2026-10-01T12:25:00Z',
      lastLoginAt: '2026-10-14T19:12:00Z',
    },
    {
      id: 'user-71122334',
      displayName: 'Rosa Flores',
      phone: '+59171122334',
      email: null,
      isActive: true,
      signInMethods: ['phone'],
      memberships: [
        { businessId: 'business-dona-rosa', businessName: 'Tienda Doña Rosa', roleName: 'Administrador', isOwner: true },
      ],
      createdAt: '2026-10-03T09:40:00Z',
      lastLoginAt: '2026-10-14T23:01:00Z',
    },
    {
      id: 'user-79900112',
      displayName: 'Fernando Suárez',
      phone: '+59179900112',
      email: null,
      isActive: false,
      signInMethods: ['phone'],
      memberships: [
        { businessId: 'business-amazonia', businessName: 'Calzados Amazonía', roleName: 'Administrador', isOwner: true },
      ],
      createdAt: '2026-10-02T13:20:00Z',
      lastLoginAt: '2026-10-05T18:00:00Z',
    },
    {
      id: 'user-68800990',
      displayName: 'Daniela Paz',
      phone: '+59168800990',
      email: 'daniela.paz@gmail.test',
      isActive: true,
      signInMethods: ['google.com'],
      memberships: [],
      createdAt: '2026-10-11T22:00:00Z',
      lastLoginAt: '2026-10-11T22:00:00Z',
    },
    {
      id: 'admin-1',
      displayName: 'Ana Vargas',
      phone: '+59170000001',
      email: 'ana@cumavi.test',
      isActive: true,
      signInMethods: ['google.com'],
      memberships: [],
      createdAt: '2026-09-20T12:00:00Z',
      lastLoginAt: '2026-10-14T22:10:00Z',
    },
    {
      id: 'admin-2',
      displayName: 'Luis Torrez',
      phone: '+59170000002',
      email: 'luis@cumavi.test',
      isActive: true,
      signInMethods: ['google.com'],
      memberships: [],
      createdAt: '2026-09-20T12:05:00Z',
      lastLoginAt: '2026-10-14T09:30:00Z',
    },
    ...pilotOwners().map(
      (owner): AdminUser => ({
        id: `user-${owner.phone.slice(-8)}`,
        displayName: owner.name,
        phone: owner.phone,
        email: owner.email,
        isActive: true,
        signInMethods: ['phone'],
        memberships: [{ businessId: owner.businessId, businessName: owner.businessName, roleName: 'Administrador', isOwner: true }],
        createdAt: owner.createdAt,
        lastLoginAt: owner.lastActivityAt,
      }),
    ),
  ];
}

/** Devices of the demo accounts: the POS on a phone, the panels in a browser. */
function devicesOf(user: AdminUser): AdminUserDevice[] {
  if (!user.lastLoginAt) return [];
  const seen = (hours: number) => new Date(new Date(user.lastLoginAt!).getTime() - hours * 60 * 60 * 1000).toISOString();
  const sells = user.memberships.length > 0;
  return [
    ...(sells
      ? [
          {
            id: `${user.id}-android`,
            platform: 'android' as const,
            name: 'Samsung Galaxy A14',
            appVersion: '1.4.0',
            lastSeenAt: seen(0),
          },
        ]
      : []),
    ...(user.memberships.some((membership) => membership.isOwner) || !sells
      ? [{ id: `${user.id}-web`, platform: 'web' as const, name: 'Chrome en Windows', appVersion: null, lastSeenAt: seen(sells ? 20 : 0) }]
      : []),
  ];
}

interface UserExtras {
  activeSessions: number;
  deactivatedAt: string | null;
  deactivatedReason: string | null;
}

export class MockUsersRepository implements UsersRepository {
  private readonly extras = new Map<string, UserExtras>();

  constructor(
    private readonly users: AdminUser[] = demoUsers(),
    private readonly delay: () => Promise<void> = mockDelay,
    /** Who acts, for the audit log (PLA-R3). */
    private readonly actor: AuditActor | null = null,
    extras?: Map<string, UserExtras>,
  ) {
    if (extras) this.extras = extras;
  }

  async get(id: string): Promise<AdminUserDetail> {
    await this.delay();
    const user = this.find(id);
    const extras = this.extrasOf(user);
    return structuredClone({
      ...user,
      identities: user.signInMethods.map((method) => ({
        method,
        identifier: method === 'phone' ? (user.phone ?? '') : (user.email ?? ''),
        linkedAt: user.createdAt,
      })),
      devices: user.isActive && extras.activeSessions > 0 ? devicesOf(user) : [],
      ...extras,
    });
  }

  async signOutAll(id: string, reason: string): Promise<void> {
    await this.delay();
    const user = this.find(id);
    this.extrasOf(user).activeSessions = 0;
    recordAdminAudit(this.actor, {
      action: 'user.sessions_revoked',
      targetType: 'user',
      targetId: user.id,
      targetName: user.displayName,
      reason: reason.trim() || null,
    });
  }

  async list({ q = '', status, page, limit }: UserQuery): Promise<Page<AdminUser>> {
    await this.delay();
    const matching = this.users
      .filter((user) => !status || user.isActive === (status === 'active'))
      .filter((user) => matchesSearch(q, [user.displayName, user.email, user.phone?.replace(/\D/g, '')]))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const start = (page - 1) * limit;
    return { items: structuredClone(matching.slice(start, start + limit)), total: matching.length, page, limit };
  }

  async setActive(id: string, isActive: boolean, reason?: string): Promise<void> {
    await this.delay();
    const user = this.find(id);
    user.isActive = isActive;
    const extras = this.extrasOf(user);
    // AUT-R4: deactivating also ends every session.
    if (!isActive) extras.activeSessions = 0;
    extras.deactivatedAt = isActive ? null : new Date().toISOString();
    extras.deactivatedReason = isActive ? null : (reason?.trim() ?? null);
    recordAdminAudit(this.actor, {
      action: isActive ? 'user.reactivated' : 'user.deactivated',
      targetType: 'user',
      targetId: user.id,
      targetName: user.displayName,
      reason: isActive ? null : (reason?.trim() ?? null),
    });
  }

  private find(id: string): AdminUser {
    const user = this.users.find((candidate) => candidate.id === id);
    if (!user) throw new ApiError({ status: 404, code: 'userNotFound', message: 'User not found' });
    return user;
  }

  private extrasOf(user: AdminUser): UserExtras {
    let extras = this.extras.get(user.id);
    if (!extras) {
      extras = {
        activeSessions: user.isActive ? devicesOf(user).length : 0,
        deactivatedAt: user.isActive ? null : '2026-10-06T10:04:00Z',
        deactivatedReason: user.isActive ? null : 'Dueño de un negocio suspendido por estafa; se revisa con su NIT.',
      };
      this.extras.set(user.id, extras);
    }
    return extras;
  }
}
