import type { ApiClient } from '@cumavi-pos/api-client';

import type { AdminAuditEntry, AdminAuditQuery, AdminAuditRepository } from '../domain/admin-audit';

/** `GET /v1/admin/audit-logs` (proposed BP4). */
export class HttpAdminAuditRepository implements AdminAuditRepository {
  constructor(private readonly api: ApiClient) {}

  list({ group, actorId, targetId, from, to, cursor, limit }: AdminAuditQuery) {
    return this.api.get<{ items: AdminAuditEntry[]; nextCursor: string | null }>('/admin/audit-logs', {
      query: { group, actorId, targetId, from, to, cursor, limit },
    });
  }
}
