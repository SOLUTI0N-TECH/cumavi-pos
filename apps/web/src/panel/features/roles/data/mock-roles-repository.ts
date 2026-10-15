import {
  BRANCH_MANAGER_PERMISSIONS,
  CASHIER_PERMISSIONS,
  STOCK_PERMISSIONS,
} from '@/panel/features/session/data/demo-accounts';
import { ALL_PERMISSIONS } from '@/panel/features/session/domain/permission-catalog';
import { mockDelay } from '@/panel/shared/mock-delay';
import type { Role, RolesRepository } from '../domain/role';

/** The four templates of roles.md, as a new business gets them (NEG-R3). */
export function templateRoles(prefix: string, memberCounts: [number, number, number, number]): Role[] {
  return [
    {
      id: `${prefix}-role-admin`,
      name: 'Administrador',
      description: 'Todo el negocio: configuración, equipo, compras y reportes.',
      templateKey: 'admin',
      isSystem: true,
      permissionKeys: [...ALL_PERMISSIONS],
      memberCount: memberCounts[0],
    },
    {
      id: `${prefix}-role-branch-manager`,
      name: 'Encargado de sucursal',
      description: 'Opera sus sucursales: ventas, caja, stock y pedidos.',
      templateKey: 'branch_manager',
      isSystem: true,
      permissionKeys: [...BRANCH_MANAGER_PERMISSIONS],
      memberCount: memberCounts[1],
    },
    {
      id: `${prefix}-role-cashier`,
      name: 'Cajero / Vendedor',
      description: 'Vende, cobra pedidos y atiende a los clientes. Cierre de caja ciego.',
      templateKey: 'cashier',
      isSystem: true,
      permissionKeys: [...CASHIER_PERMISSIONS],
      memberCount: memberCounts[2],
    },
    {
      id: `${prefix}-role-stock`,
      name: 'Almacén',
      description: 'Productos, ingresos, ajustes y transferencias de stock.',
      templateKey: 'stock',
      isSystem: true,
      permissionKeys: [...STOCK_PERMISSIONS],
      memberCount: memberCounts[3],
    },
  ];
}

const DEMO_ROLES: Record<string, Role[]> = {
  'business-illimani': templateRoles('illimani', [1, 1, 1, 1]),
  'business-patitas': templateRoles('patitas', [1, 0, 0, 0]),
};

export class MockRolesRepository implements RolesRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(): Promise<Role[]> {
    await this.delay();
    return structuredClone(DEMO_ROLES[this.businessId] ?? []);
  }
}
