// Audit log of the business (proposed BN6: `GET /v1/audit-logs` with
// `audit.view`): the sensitive actions the modules mark for audit.

export type AuditAction =
  | 'member.invited'
  | 'member.role_changed'
  | 'member.suspended'
  | 'member.reactivated'
  | 'member.removed'
  | 'role.created'
  | 'role.updated'
  | 'role.deleted'
  | 'sale.cancelled'
  | 'sale.returned'
  | 'stock.adjusted'
  | 'cash.closed_with_difference'
  | 'payment_method.updated'
  | 'customer.deleted'
  | 'purchase.confirmed'
  | 'purchase.cancelled'
  | 'purchase.closed'
  | 'purchase.paid';

export type AuditGroup = 'team' | 'sales' | 'inventory' | 'purchases' | 'cash' | 'settings';

export const AUDIT_GROUPS: readonly AuditGroup[] = ['team', 'sales', 'inventory', 'purchases', 'cash', 'settings'];

const GROUP_OF: Record<AuditAction, AuditGroup> = {
  'member.invited': 'team',
  'member.role_changed': 'team',
  'member.suspended': 'team',
  'member.reactivated': 'team',
  'member.removed': 'team',
  'role.created': 'team',
  'role.updated': 'team',
  'role.deleted': 'team',
  'sale.cancelled': 'sales',
  'sale.returned': 'sales',
  'stock.adjusted': 'inventory',
  'cash.closed_with_difference': 'cash',
  'payment_method.updated': 'settings',
  'customer.deleted': 'settings',
  // compras.md §11: confirmations, cancellations and payments.
  'purchase.confirmed': 'purchases',
  'purchase.cancelled': 'purchases',
  'purchase.closed': 'purchases',
  'purchase.paid': 'purchases',
};

export function groupOf(action: AuditAction): AuditGroup {
  return GROUP_OF[action];
}

export function actionsOf(group: AuditGroup): AuditAction[] {
  return (Object.keys(GROUP_OF) as AuditAction[]).filter((action) => GROUP_OF[action] === group);
}

export interface AuditEntry {
  id: string;
  at: string;
  action: AuditAction;
  /** Who did it (copied name). */
  actorName: string;
  branchId: string | null;
  /** What it was done to: `Venta #0019`, `Carla Mamani`, `Cajero / Vendedor`. */
  target: string;
  /** Link inside the panel, relative to `/panel/<slug>/`, when the record still exists. */
  targetPath: string | null;
  /** Reason or note typed by the person. */
  note: string | null;
  /** Bs involved: sale total, refund, cash difference. */
  amount: number | null;
  /** Units added or removed (stock adjustments). */
  quantity: number | null;
  /** What changed: old and new role, or the role of an invitation (only `to`). */
  from: string | null;
  to: string | null;
}

export interface AuditQuery {
  group?: AuditGroup;
  /** `YYYY-MM-DD` in Bolivia, inclusive. */
  from?: string;
  to?: string;
  cursor?: string;
  limit: number;
}

export interface AuditRepository {
  list(query: AuditQuery): Promise<{ items: AuditEntry[]; nextCursor: string | null }>;
}
