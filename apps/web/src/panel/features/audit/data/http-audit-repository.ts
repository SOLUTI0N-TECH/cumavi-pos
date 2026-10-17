import type { ApiClient } from '@cumavi-pos/api-client';

import type { AuditEntry, AuditQuery, AuditRepository } from '../domain/audit';

/** The API's `to` is exclusive; the panel's dates are inclusive. */
function nextDay(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** Proposed `GET /v1/audit-logs` (BN6), every branch of the business. */
export class HttpAuditRepository implements AuditRepository {
  constructor(private readonly api: ApiClient) {}

  list({ group, from, to, cursor, limit }: AuditQuery): Promise<{ items: AuditEntry[]; nextCursor: string | null }> {
    return this.api.get<{ items: AuditEntry[]; nextCursor: string | null }>('/audit-logs', {
      query: { group, from, to: nextDay(to), cursor, limit },
    });
  }
}
