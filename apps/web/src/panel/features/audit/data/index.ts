import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { AuditRepository } from '../domain/audit';
import { HttpAuditRepository } from './http-audit-repository';
import { MockAuditRepository } from './mock-audit-repository';

/** The demo log reads the other demo modules: simulate `team` with the rest. */
export function auditRepository(api: ApiClient, businessId: string): AuditRepository {
  return usesMockData('team') ? new MockAuditRepository(businessId) : new HttpAuditRepository(api);
}
