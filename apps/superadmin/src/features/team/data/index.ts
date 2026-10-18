import type { ApiClient } from '@cumavi-pos/api-client';

import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { mockUsersState } from '@/features/users/data';
import { usesMockData } from '@/shared/config';
import type { TeamRepository } from '../domain/superadmin';
import { HttpTeamRepository } from './http-team-repository';
import { demoTeam, MockTeamRepository, type TeamState } from './mock-team-repository';

let state: TeamState | undefined;

/** Demo team (people come from the users demo) or the API; `actor` signs the audit log. */
export function teamRepository(api: ApiClient, actor: AuditActor): TeamRepository {
  if (usesMockData('team')) {
    state ??= demoTeam();
    return new MockTeamRepository(state, mockUsersState(), actor);
  }
  return new HttpTeamRepository(api);
}
