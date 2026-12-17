import { describe, expect, it } from 'vitest';

import { roleFromApi } from './http-roles-repository';

describe('roleFromApi', () => {
  it('reads the permission keys from `permissions`', () => {
    const role = roleFromApi({
      id: 'r1',
      name: 'Almacén',
      description: null,
      templateKey: 'stock',
      isSystem: true,
      permissions: ['product.create', 'stock.receive'],
      memberCount: 1,
    });
    expect(role.permissionKeys).toEqual(['product.create', 'stock.receive']);
    expect(role).not.toHaveProperty('permissions');
  });
});
