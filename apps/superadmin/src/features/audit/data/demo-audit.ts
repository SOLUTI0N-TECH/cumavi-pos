import type { AdminAuditEntry, AuditActor } from '../domain/admin-audit';

// Demo audit log, shared by the demo repositories: suspending a business,
// deactivating a user or changing the team writes here, like the API would.

const ANA: AuditActor = { id: 'admin-1', name: 'Ana Vargas' };

const blank = { from: null, to: null, reason: null, ip: '181.115.130.21' } as const;

function seed(): AdminAuditEntry[] {
  return [
    {
      ...blank,
      id: 'admin-audit-1',
      at: '2026-09-20T12:05:00Z',
      action: 'superadmin.added',
      actorId: ANA.id,
      actorName: ANA.name,
      targetType: 'user',
      targetId: 'admin-2',
      targetName: 'Luis Torrez',
      to: 'Soporte',
    },
    {
      ...blank,
      id: 'admin-audit-2',
      at: '2026-10-06T10:00:00Z',
      action: 'business.suspended',
      actorId: ANA.id,
      actorName: ANA.name,
      targetType: 'business',
      targetId: 'business-amazonia',
      targetName: 'Calzados Amazonía',
      reason: 'Varios pedidos en línea reportados como estafa por los compradores.',
    },
    {
      ...blank,
      id: 'admin-audit-3',
      at: '2026-10-06T10:04:00Z',
      action: 'user.deactivated',
      actorId: ANA.id,
      actorName: ANA.name,
      targetType: 'user',
      targetId: 'user-79900112',
      targetName: 'Fernando Suárez',
      reason: 'Dueño de un negocio suspendido por estafa; se revisa con su NIT.',
    },
    {
      ...blank,
      id: 'admin-audit-4',
      at: '2026-10-09T15:00:00Z',
      action: 'business.suspended',
      actorId: ANA.id,
      actorName: ANA.name,
      targetType: 'business',
      targetId: 'business-patitas',
      targetName: 'Veterinaria Patitas',
      reason: 'Datos de contacto falsos en el registro; pedimos verificar el NIT.',
    },
    {
      ...blank,
      id: 'admin-audit-5',
      at: '2026-10-13T17:20:00Z',
      action: 'user.sessions_revoked',
      actorId: 'admin-2',
      actorName: 'Luis Torrez',
      targetType: 'user',
      targetId: 'user-76543212',
      targetName: 'Jorge Choque',
      reason: 'Perdió su celular; pidió cerrar sus sesiones.',
      ip: '200.87.112.40',
    },
  ];
}

let log: AdminAuditEntry[] | undefined;
let counter = 0;

export function mockAdminAuditLog(): AdminAuditEntry[] {
  log ??= seed();
  return log;
}

/** Writes an action of the demo, as the API does in the same transaction (PLA-R3). */
export function recordAdminAudit(
  actor: AuditActor | null,
  entry: Pick<AdminAuditEntry, 'action' | 'targetType' | 'targetId' | 'targetName'> &
    Partial<Pick<AdminAuditEntry, 'from' | 'to' | 'reason'>>,
): void {
  if (!actor) return;
  mockAdminAuditLog().push({
    from: null,
    to: null,
    reason: null,
    ...entry,
    id: `admin-audit-new-${(counter += 1)}`,
    at: new Date().toISOString(),
    actorId: actor.id,
    actorName: actor.name,
    ip: '127.0.0.1',
  });
}

export function resetMockAdminAudit(): void {
  log = undefined;
}
