import type { AuthUser, Membership, MembershipBusiness } from '@cumavi-pos/api-client';

import { ALL_PERMISSIONS, type Permission } from '../domain/permission-catalog';

// Demo data of the mock flavor: the same store as packages/mock-catalog and
// one person per role template, with the emails, password and phones of the
// backend's demo seeder (duena@, encargado@, cajero@ and almacen@illimani.test,
// 76543210-76543213). Permissions follow docs/modulos/roles.md §6.

/** Password of every demo account, the same as the backend's demo seeder. */
export const DEMO_PASSWORD = 'Demo1234';

const ILLIMANI: MembershipBusiness = {
  id: 'business-illimani',
  slug: 'illimani-store',
  name: 'Illimani Store',
  status: 'active',
};

/** Second business of the owner, suspended, to see the business picker and the suspended screen. */
const PATITAS: MembershipBusiness = {
  id: 'business-patitas',
  slug: 'veterinaria-patitas',
  name: 'Veterinaria Patitas',
  status: 'suspended',
};

const C1 = { id: 'branch-c1', name: 'Sopocachi', code: 'C1' };
const C2 = { id: 'branch-c2', name: 'Miraflores', code: 'C2' };

export const BRANCH_MANAGER_PERMISSIONS: Permission[] = [
  'member.view',
  'category.manage',
  'product.view',
  'product.create',
  'product.update',
  'product.view_cost',
  'product.branch_price',
  'stock.view_all_branches',
  'stock.receive',
  'stock.adjust',
  'stock.transfer_send',
  'stock.transfer_receive',
  'stock.movements_view',
  'cash_register.manage',
  'cash.open',
  'cash.close',
  'cash.movement',
  'cash.view_expected',
  'cash.view_all_sessions',
  'sale.create',
  'sale.discount',
  'sale.view_own',
  'sale.view_all',
  'sale.cancel',
  'sale.return',
  'customer.view',
  'customer.manage',
  'supplier.manage',
  'purchase.view',
  'purchase.create',
  'purchase.receive',
  'order.view',
  'order.manage',
  'order.convert',
  'report.sales',
];

export const CASHIER_PERMISSIONS: Permission[] = [
  'product.view',
  'cash.open',
  'cash.close',
  'cash.movement',
  'sale.create',
  'sale.discount',
  'sale.view_own',
  'customer.view',
  'customer.manage',
  'order.view',
  'order.manage',
  'order.convert',
];

export const STOCK_PERMISSIONS: Permission[] = [
  'category.manage',
  'product.view',
  'product.create',
  'product.update',
  'stock.view_all_branches',
  'stock.receive',
  'stock.adjust',
  'stock.transfer_send',
  'stock.transfer_receive',
  'stock.movements_view',
  'supplier.manage',
  'purchase.view',
  'purchase.receive',
];

export interface DemoAccount {
  phone: string;
  user: AuthUser;
  memberships: Membership[];
}

function user(id: string, displayName: string, phone: string, email: string): AuthUser {
  return { id, displayName, phone: `+591${phone}`, email };
}

export const DEMO_ACCOUNTS: DemoAccount[] = [
  {
    phone: '76543210',
    user: user('user-owner', 'Valeria Quispe', '76543210', 'duena@illimani.test'),
    memberships: [
      {
        id: 'membership-owner',
        business: ILLIMANI,
        role: { id: 'role-admin', name: 'Administrador' },
        permissions: [...ALL_PERMISSIONS],
        branches: [C1, C2],
        allBranches: true,
        isOwner: true,
      },
      {
        id: 'membership-owner-patitas',
        business: PATITAS,
        role: { id: 'role-admin-patitas', name: 'Administrador' },
        permissions: [...ALL_PERMISSIONS],
        branches: [{ id: 'branch-patitas', name: 'Equipetrol', code: 'C1' }],
        allBranches: true,
        isOwner: true,
      },
    ],
  },
  {
    phone: '76543211',
    user: user('user-manager', 'Carla Mamani', '76543211', 'encargado@illimani.test'),
    memberships: [
      {
        id: 'membership-manager',
        business: ILLIMANI,
        role: { id: 'role-branch-manager', name: 'Encargado de sucursal' },
        permissions: BRANCH_MANAGER_PERMISSIONS,
        branches: [C1],
        isOwner: false,
      },
    ],
  },
  {
    phone: '76543212',
    user: user('user-cashier', 'Jorge Choque', '76543212', 'cajero@illimani.test'),
    memberships: [
      {
        id: 'membership-cashier',
        business: ILLIMANI,
        role: { id: 'role-cashier', name: 'Cajero / Vendedor' },
        permissions: CASHIER_PERMISSIONS,
        branches: [C2],
        isOwner: false,
      },
    ],
  },
  {
    phone: '76543213',
    user: user('user-stock', 'Rosa Condori', '76543213', 'almacen@illimani.test'),
    memberships: [
      {
        id: 'membership-stock',
        business: ILLIMANI,
        role: { id: 'role-stock', name: 'Almacén' },
        permissions: STOCK_PERMISSIONS,
        branches: [C1, C2],
        isOwner: false,
      },
    ],
  },
];
