// Audit log of the Cumavi team (PLA-R3, proposed BP4 `GET /v1/admin/audit-logs`
// with `platform.audit.view`): every action a superadmin takes, with its reason.

export type AdminAuditAction =
  | 'business.created'
  | 'business.owner_invited'
  | 'business.suspended'
  | 'business.reactivated'
  | 'user.deactivated'
  | 'user.reactivated'
  | 'user.sessions_revoked'
  | 'superadmin.added'
  | 'superadmin.role_changed'
  | 'superadmin.removed'
  | 'subscription.payment_recorded'
  | 'subscription.invoice_voided'
  | 'subscription.trial_extended'
  | 'subscription.courtesy_granted'
  | 'subscription.plan_changed'
  | 'subscription.cancelled'
  | 'subscription.resumed'
  | 'subscription.report_rejected'
  | 'plan.created'
  | 'plan.updated'
  | 'billing.updated';

export type AdminAuditGroup = 'businesses' | 'subscriptions' | 'users' | 'team';

export const ADMIN_AUDIT_GROUPS: readonly AdminAuditGroup[] = ['businesses', 'subscriptions', 'users', 'team'];

const GROUP_OF: Record<AdminAuditAction, AdminAuditGroup> = {
  'business.created': 'businesses',
  'business.owner_invited': 'businesses',
  'business.suspended': 'businesses',
  'business.reactivated': 'businesses',
  'user.deactivated': 'users',
  'user.reactivated': 'users',
  'user.sessions_revoked': 'users',
  'superadmin.added': 'team',
  'superadmin.role_changed': 'team',
  'superadmin.removed': 'team',
  'subscription.payment_recorded': 'subscriptions',
  'subscription.invoice_voided': 'subscriptions',
  'subscription.trial_extended': 'subscriptions',
  'subscription.courtesy_granted': 'subscriptions',
  'subscription.plan_changed': 'subscriptions',
  'subscription.cancelled': 'subscriptions',
  'subscription.resumed': 'subscriptions',
  'subscription.report_rejected': 'subscriptions',
  'plan.created': 'subscriptions',
  'plan.updated': 'subscriptions',
  'billing.updated': 'subscriptions',
};

export function groupOf(action: AdminAuditAction): AdminAuditGroup {
  return GROUP_OF[action];
}

export function actionsOf(group: AdminAuditGroup): AdminAuditAction[] {
  return (Object.keys(GROUP_OF) as AdminAuditAction[]).filter((action) => GROUP_OF[action] === group);
}

/** Who did it: the superadmin signed in. */
export interface AuditActor {
  id: string;
  name: string;
}

export interface AdminAuditEntry {
  id: string;
  at: string;
  action: AdminAuditAction;
  actorId: string;
  actorName: string;
  /** A plan, or the billing details of Cumavi (`billing-settings`). */
  targetType: 'business' | 'user' | 'plan';
  targetId: string;
  /** Copied when it happened. */
  targetName: string;
  /** ADM-R2. */
  reason: string | null;
  /** Role change, the role given, a plan change, a charge number or a date (`YYYY-MM-DD`): `from` → `to`. */
  from: string | null;
  to: string | null;
  ip: string | null;
}

export interface AdminAuditQuery {
  group?: AdminAuditGroup;
  actorId?: string;
  /** A business or a user. */
  targetId?: string;
  /** `YYYY-MM-DD` in Bolivia, inclusive. */
  from?: string;
  to?: string;
  cursor?: string;
  limit: number;
}

export interface AdminAuditRepository {
  list(query: AdminAuditQuery): Promise<{ items: AdminAuditEntry[]; nextCursor: string | null }>;
}

/** Bolivian date of an ISO time (UTC−4 all year). */
export function boliviaDate(iso: string): string {
  return new Date(new Date(iso).getTime() - 4 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
