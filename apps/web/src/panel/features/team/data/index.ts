import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { TeamRepository } from '../domain/member';
import { HttpTeamRepository } from './http-team-repository';
import { MockTeamRepository } from './mock-team-repository';

/** Demo team shares its state with the demo roles: simulate `team` together with `roles`. */
export function teamRepository(
  api: ApiClient,
  businessId: string,
  actorName: string,
): TeamRepository {
  return usesMockData('team') ? new MockTeamRepository(businessId, actorName) : new HttpTeamRepository(api);
}
