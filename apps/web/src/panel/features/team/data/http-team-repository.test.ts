import { describe, expect, it } from 'vitest';

import { memberFromApi } from './http-team-repository';

describe('team mapping', () => {
  it('reads the member as the panel names it', () => {
    const member = memberFromApi({
      id: 'm1',
      userId: 'u1',
      displayName: 'Jorge Rojas',
      email: 'almacen@illimani.test',
      phone: '+59171234567',
      isOwner: false,
      status: 'active',
      role: { id: 'r1', name: 'Almacén' },
      allBranches: false,
      branches: [{ id: 'b1' }, { id: 'b2' }],
      joinedAt: '2026-12-10T12:00:00Z',
    });
    expect(member).toMatchObject({ name: 'Jorge Rojas', email: 'almacen@illimani.test', phone: '71234567', branchIds: ['b1', 'b2'] });
  });
});
