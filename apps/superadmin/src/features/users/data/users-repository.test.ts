import { describe, expect, it } from 'vitest';

import { signInMethodKey } from '../domain/admin-user';
import { demoUsers, MockUsersRepository } from './mock-users-repository';

const noDelay = async () => {};

describe('MockUsersRepository', () => {
  it('searches by name, email or phone', async () => {
    const repository = new MockUsersRepository(demoUsers(), noDelay);
    expect((await repository.list({ q: 'carla', page: 1, limit: 20 })).items[0]?.id).toBe('user-76543211');
    expect((await repository.list({ q: 'cumavi.test', page: 1, limit: 20 })).total).toBe(2);
    expect((await repository.list({ q: '79900112', page: 1, limit: 20 })).items[0]?.displayName).toBe(
      'Fernando Suárez',
    );
  });

  it('filters by status and toggles it', async () => {
    const repository = new MockUsersRepository(demoUsers(), noDelay);
    expect((await repository.list({ status: 'inactive', page: 1, limit: 20 })).total).toBe(1);

    await repository.setActive('user-76543212', false);
    expect((await repository.list({ status: 'inactive', page: 1, limit: 20 })).total).toBe(2);

    await repository.setActive('user-76543212', true);
    expect((await repository.list({ status: 'inactive', page: 1, limit: 20 })).total).toBe(1);
  });

  it('labels sign-in methods without dotted keys', () => {
    expect(signInMethodKey('google.com')).toBe('google');
    expect(signInMethodKey('phone')).toBe('phone');
  });
});
