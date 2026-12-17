import type { ApiClient } from '@cumavi-pos/api-client';

import { actionsOf, type AuditAction, type AuditEntry, type AuditGroup, type AuditQuery, type AuditRepository } from '../domain/audit';

/** The API's `to` is exclusive; the panel's dates are inclusive. */
function nextDay(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** An entry as `/v1/audit-logs` returns it: the details live in `data`. */
interface ApiAuditEntry {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  data: Record<string, unknown> | null;
  user: { id: string; name: string } | null;
  createdAt: string;
}

/** Backend actions the panel names differently; the rest keep their name. */
const ACTION_FROM_API: Record<string, AuditAction> = {
  'cash_session.closed_with_difference': 'cash.closed_with_difference',
  'member.created': 'member.invited',
};

/** Backend action patterns of each group of the filter. */
const GROUP_PATTERNS: Record<AuditGroup, string> = {
  team: 'member.*,role.*',
  sales: 'sale.*',
  inventory: 'stock.*',
  purchases: 'purchase.*',
  cash: 'cash_session.*',
  settings: 'payment_method.*,customer.*',
};

const KNOWN = new Set<string>((Object.keys(GROUP_PATTERNS) as AuditGroup[]).flatMap((group) => actionsOf(group)));

const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() ? value : null);
const amount = (value: unknown): number | null => {
  const number = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : NaN;
  return Number.isFinite(number) ? number : null;
};

/** The panel's entry, or null for actions the panel does not show yet. */
export function auditEntryFromApi(entry: ApiAuditEntry): AuditEntry | null {
  const action = ACTION_FROM_API[entry.action] ?? (entry.action as AuditAction);
  if (!KNOWN.has(action)) return null;
  const data = entry.data ?? {};
  const lines = Array.isArray(data.lines) ? (data.lines as { delta?: number }[]) : null;
  let target = text(data.name) ?? text(data.number) ?? text(data.email) ?? '';
  let targetPath: string | null = null;
  if (action === 'sale.cancelled' && entry.entityId) {
    if (typeof data.number === 'number') target = `#${String(data.number).padStart(4, '0')}`;
    targetPath = `ventas/${entry.entityId}`;
  }
  if (action === 'sale.returned' && text(data.saleId)) targetPath = `ventas/${data.saleId as string}`;
  if (action.startsWith('purchase.') && entry.entityId) targetPath = `compras/${entry.entityId}`;
  if (action === 'stock.adjusted' && lines) target = lines.length === 1 ? '1 producto' : `${lines.length} productos`;
  return {
    id: entry.id,
    at: entry.createdAt,
    action,
    actorName: entry.user?.name ?? 'Sistema',
    branchId: text(data.branchId),
    target,
    targetPath,
    note: text(data.reason),
    amount: amount(data.difference ?? data.amount ?? data.total),
    quantity: lines ? lines.reduce((sum, line) => sum + (line.delta ?? 0), 0) : null,
    from: text(data.previousName),
    to: null,
  };
}

/** `/v1/audit-logs` (needs `audit.view`). */
export class HttpAuditRepository implements AuditRepository {
  constructor(private readonly api: ApiClient) {}

  async list({ group, from, to, cursor, limit }: AuditQuery): Promise<{ items: AuditEntry[]; nextCursor: string | null }> {
    const page = await this.api.get<{ items: ApiAuditEntry[]; nextCursor: string | null }>('/audit-logs', {
      query: { action: group && GROUP_PATTERNS[group], from, to: nextDay(to), cursor, limit },
    });
    // `member.removed` comes without a name: take the email of the same
    // membership from another entry of the page, when there is one.
    const known = new Map<string, string>();
    for (const entry of page.items) {
      const label = text(entry.data?.name) ?? text(entry.data?.email);
      if (entry.entity === 'membership' && entry.entityId && label) known.set(entry.entityId, label);
    }
    const items = page.items.flatMap((entry) => {
      const mapped = auditEntryFromApi(entry);
      if (!mapped) return [];
      if (!mapped.target && entry.action === 'member.removed') mapped.target = (entry.entityId && known.get(entry.entityId)) || 'una persona';
      return [mapped];
    });
    return { items, nextCursor: page.nextCursor };
  }
}
