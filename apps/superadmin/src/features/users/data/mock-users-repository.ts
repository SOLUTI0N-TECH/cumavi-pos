import { ApiError, type Page } from '@cumavi-pos/api-client';

import { matchesSearch, mockDelay } from '@/shared/search';
import type { AdminUser, UserQuery, UsersRepository } from '../domain/admin-user';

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
  ];
}

export class MockUsersRepository implements UsersRepository {
  constructor(
    private readonly users: AdminUser[] = demoUsers(),
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list({ q = '', status, page, limit }: UserQuery): Promise<Page<AdminUser>> {
    await this.delay();
    const matching = this.users
      .filter((user) => !status || user.isActive === (status === 'active'))
      .filter((user) => matchesSearch(q, [user.displayName, user.email, user.phone?.replace(/\D/g, '')]))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const start = (page - 1) * limit;
    return { items: structuredClone(matching.slice(start, start + limit)), total: matching.length, page, limit };
  }

  async setActive(id: string, isActive: boolean): Promise<void> {
    await this.delay();
    const user = this.users.find((candidate) => candidate.id === id);
    if (!user) throw new ApiError({ status: 404, code: 'notFound', message: 'User not found' });
    user.isActive = isActive;
  }
}
