import type { AuditEntry } from '@/panel/features/audit/domain/audit';
import type { Role } from '@/panel/features/roles/domain/role';
import {
  BRANCH_MANAGER_PERMISSIONS,
  CASHIER_PERMISSIONS,
  STOCK_PERMISSIONS,
} from '@/panel/features/session/data/demo-accounts';
import { ALL_PERMISSIONS } from '@/panel/features/session/domain/permission-catalog';
import type { Invitation, Member } from '../domain/member';

// Demo team of a business: its roles, members (the demo accounts, plus one
// suspended cashier), pending invitations and the audit entries of team and
// role changes. Roles and Equipo read and change this same state.
//
// Demo limit: changing someone's role here does not change what that demo
// account can do when signing in (the demo sessions are fixed).

export type StoredRole = Omit<Role, 'memberCount'>;

export interface TeamState {
  roles: StoredRole[];
  members: Member[];
  invitations: Invitation[];
  log: AuditEntry[];
}

const DAY = 24 * 60 * 60 * 1000;
const states = new Map<string, TeamState>();

/** The four templates of roles.md, as a new business gets them (NEG-R3). */
export function templateRoles(prefix: string): StoredRole[] {
  return [
    {
      id: `${prefix}-role-admin`,
      name: 'Administrador',
      description: 'Todo el negocio: configuración, equipo, compras y reportes.',
      templateKey: 'admin',
      isSystem: true,
      permissionKeys: [...ALL_PERMISSIONS],
    },
    {
      id: `${prefix}-role-branch-manager`,
      name: 'Encargado de sucursal',
      description: 'Opera sus sucursales: ventas, caja, stock y pedidos.',
      templateKey: 'branch_manager',
      isSystem: true,
      permissionKeys: [...BRANCH_MANAGER_PERMISSIONS],
    },
    {
      id: `${prefix}-role-cashier`,
      name: 'Cajero / Vendedor',
      description: 'Vende, cobra pedidos y atiende a los clientes. Cierre de caja ciego.',
      templateKey: 'cashier',
      isSystem: true,
      permissionKeys: [...CASHIER_PERMISSIONS],
    },
    {
      id: `${prefix}-role-stock`,
      name: 'Almacén',
      description: 'Productos, ingresos, ajustes y transferencias de stock.',
      templateKey: 'stock',
      isSystem: true,
      permissionKeys: [...STOCK_PERMISSIONS],
    },
  ];
}

function seed(businessId: string, now: number): TeamState {
  const ago = (days: number) => new Date(now - days * DAY).toISOString();
  if (businessId === 'business-patitas') {
    const roles = templateRoles('patitas');
    return {
      roles,
      members: [
        {
          id: 'membership-owner-patitas',
          userId: 'user-owner',
          name: 'Valeria Quispe',
          phone: '76543210',
          role: { id: roles[0]!.id, name: roles[0]!.name },
          isOwner: true,
          allBranches: true,
          branchIds: [],
          status: 'active',
          joinedAt: ago(200),
        },
      ],
      invitations: [],
      log: [],
    };
  }
  if (businessId !== 'business-illimani') return { roles: templateRoles(businessId), members: [], invitations: [], log: [] };
  const roles = templateRoles('illimani');
  const [admin, manager, cashier, stock] = roles as [StoredRole, StoredRole, StoredRole, StoredRole];
  const ref = (role: StoredRole) => ({ id: role.id, name: role.name });
  return {
    roles,
    members: [
      {
        id: 'membership-owner',
        userId: 'user-owner',
        name: 'Valeria Quispe',
        phone: '76543210',
        role: ref(admin),
        isOwner: true,
        allBranches: true,
        branchIds: [],
        status: 'active',
        joinedAt: ago(320),
      },
      {
        id: 'membership-manager',
        userId: 'user-manager',
        name: 'Carla Mamani',
        phone: '76543211',
        role: ref(manager),
        isOwner: false,
        allBranches: false,
        branchIds: ['branch-c1'],
        status: 'active',
        joinedAt: ago(240),
      },
      {
        id: 'membership-cashier',
        userId: 'user-cashier',
        name: 'Jorge Choque',
        phone: '76543212',
        role: ref(cashier),
        isOwner: false,
        allBranches: false,
        branchIds: ['branch-c2'],
        status: 'active',
        joinedAt: ago(120),
      },
      {
        id: 'membership-stock',
        userId: 'user-stock',
        name: 'Rosa Condori',
        phone: '76543213',
        role: ref(stock),
        isOwner: false,
        allBranches: false,
        branchIds: ['branch-c1', 'branch-c2'],
        status: 'active',
        joinedAt: ago(90),
      },
      {
        id: 'membership-former',
        userId: 'user-former',
        name: 'Miguel Ticona',
        phone: '76543214',
        role: ref(cashier),
        isOwner: false,
        allBranches: false,
        branchIds: ['branch-c1'],
        status: 'suspended',
        joinedAt: ago(150),
      },
    ],
    invitations: [
      {
        id: 'invitation-1',
        phone: '71122334',
        role: ref(cashier),
        allBranches: false,
        branchIds: ['branch-c2'],
        invitedBy: 'Valeria Quispe',
        createdAt: ago(2),
        expiresAt: new Date(now + 5 * DAY).toISOString(),
      },
      {
        id: 'invitation-2',
        phone: '72233445',
        role: ref(stock),
        allBranches: false,
        branchIds: ['branch-c1'],
        invitedBy: 'Valeria Quispe',
        createdAt: ago(9),
        expiresAt: ago(2),
      },
    ],
    log: [
      {
        id: 'audit-team-1',
        at: ago(12),
        action: 'member.suspended',
        actorName: 'Valeria Quispe',
        branchId: null,
        target: 'Miguel Ticona',
        targetPath: 'configuracion/equipo/',
        note: 'Ya no trabaja en la tienda',
        amount: null,
        quantity: null,
        from: null,
        to: null,
      },
      {
        id: 'audit-team-2',
        at: ago(9),
        action: 'member.invited',
        actorName: 'Valeria Quispe',
        branchId: null,
        target: '7223 3445',
        targetPath: 'configuracion/equipo/',
        note: null,
        amount: null,
        quantity: null,
        from: null,
        to: stock.name,
      },
      {
        id: 'audit-team-3',
        at: ago(2),
        action: 'member.invited',
        actorName: 'Valeria Quispe',
        branchId: null,
        target: '7112 2334',
        targetPath: 'configuracion/equipo/',
        note: null,
        amount: null,
        quantity: null,
        from: null,
        to: cashier.name,
      },
    ],
  };
}

export function mockTeamState(businessId: string): TeamState {
  let state = states.get(businessId);
  if (!state) {
    state = seed(businessId, Date.now());
    states.set(businessId, state);
  }
  return state;
}

export function resetMockTeam(businessId: string): void {
  states.delete(businessId);
}

let counter = 0;

/** Adds a team or role change to the demo audit log. */
export function logTeamChange(
  state: TeamState,
  entry: Pick<AuditEntry, 'action' | 'actorName' | 'target' | 'targetPath'> & Partial<Pick<AuditEntry, 'note' | 'from' | 'to'>>,
): void {
  state.log.push({
    note: null,
    from: null,
    to: null,
    ...entry,
    amount: null,
    quantity: null,
    id: `audit-team-live-${(counter += 1)}`,
    at: new Date().toISOString(),
    branchId: null,
  });
}
