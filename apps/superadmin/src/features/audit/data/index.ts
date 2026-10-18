import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/shared/config';
import type { AdminAuditRepository } from '../domain/admin-audit';
import { HttpAdminAuditRepository } from './http-audit-repository';
import { MockAdminAuditRepository } from './mock-audit-repository';

/** Demo log (written by the other demo repositories) or `/v1/admin/audit-logs`. */
export function adminAuditRepository(api: ApiClient): AdminAuditRepository {
  return usesMockData('audit') ? new MockAdminAuditRepository() : new HttpAdminAuditRepository(api);
}
