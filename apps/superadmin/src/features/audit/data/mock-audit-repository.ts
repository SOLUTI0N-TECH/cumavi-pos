import { mockDelay } from '@/shared/search';
import {
  actionsOf,
  type AdminAuditEntry,
  type AdminAuditQuery,
  type AdminAuditRepository,
  boliviaDate,
} from '../domain/admin-audit';
import { mockAdminAuditLog } from './demo-audit';

export class MockAdminAuditRepository implements AdminAuditRepository {
  constructor(private readonly delay: () => Promise<void> = mockDelay) {}

  async list(query: AdminAuditQuery): Promise<{ items: AdminAuditEntry[]; nextCursor: string | null }> {
    await this.delay();
    const actions = query.group ? new Set(actionsOf(query.group)) : null;
    const matching = mockAdminAuditLog()
      .filter((entry) => !actions || actions.has(entry.action))
      .filter((entry) => !query.actorId || entry.actorId === query.actorId)
      .filter((entry) => !query.targetId || entry.targetId === query.targetId)
      .filter((entry) => !query.from || boliviaDate(entry.at) >= query.from)
      .filter((entry) => !query.to || boliviaDate(entry.at) <= query.to)
      .sort((a, b) => b.at.localeCompare(a.at));
    const start = Number(query.cursor ?? 0) || 0;
    const next = start + query.limit;
    return { items: structuredClone(matching.slice(start, next)), nextCursor: next < matching.length ? String(next) : null };
  }
}
