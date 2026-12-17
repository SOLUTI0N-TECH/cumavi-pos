import { type ApiClient, ApiError } from '@cumavi-pos/api-client';
import { describe, expect, it, vi } from 'vitest';

import { type ApiBusiness, type ApiBusinessRow, businessFromApi, HttpBusinessesRepository, phoneE164 } from './http-businesses-repository';

const row: ApiBusinessRow = {
  id: 'b1',
  name: 'Illimani Store',
  slug: 'illimani-store',
  status: 'suspended',
  suspendedReason: 'Pago pendiente de marzo',
  owner: { id: 'u1', name: 'Carla Mamani', phone: '70000001' },
  branchCount: 2,
  memberCount: 4,
  createdAt: '2026-12-01T12:00:00Z',
};

const profile: ApiBusiness = {
  id: 'b1',
  slug: 'illimani-store',
  name: 'Illimani Store',
  type: 'clothing_and_footwear',
  department: 'la_paz',
  city: null,
  taxId: null,
  status: 'suspended',
  createdAt: '2026-12-01T12:00:00Z',
};

describe('businesses of /v1/admin/businesses', () => {
  it('maps the row and the profile', () => {
    const business = businessFromApi(row, profile);
    expect(business).toMatchObject({
      type: 'clothing_and_footwear',
      department: 'la_paz',
      city: '',
      owner: { id: 'u1', displayName: 'Carla Mamani', phone: '+59170000001', email: null },
      ownerInvitation: null,
      metrics: { branches: 2, members: 4 },
    });
    expect(phoneE164(null)).toBeNull();
  });

  it('sends only the filters the backend accepts and reads each profile', async () => {
    const get = vi.fn(async (path: string) => (path === '/admin/businesses' ? { items: [row], total: 1, page: 1, limit: 20 } : profile));
    const repository = new HttpBusinessesRepository({ get } as unknown as ApiClient);
    const page = await repository.list({ q: ' illimani ', status: 'suspended', type: 'clothing_and_footwear', activity: 'selling', sort: 'sales', page: 1, limit: 20 });
    expect(get).toHaveBeenCalledWith('/admin/businesses', { query: { q: 'illimani', status: 'suspended', page: 1, limit: 20 } });
    expect(page.items[0]).toMatchObject({ id: 'b1', type: 'clothing_and_footwear' });
  });

  it('builds the detail with the owner of the list and a closed store', async () => {
    const get = vi.fn(async (path: string) => {
      if (path === '/admin/businesses') return { items: [{ ...row, id: 'other' }, row], total: 2, page: 1, limit: 20 };
      if (path.startsWith('/public/stores/')) throw new ApiError({ status: 404, code: 'storeNotFound', message: '' });
      return profile;
    });
    const detail = await new HttpBusinessesRepository({ get } as unknown as ApiClient).get('b1');
    expect(detail).toMatchObject({ suspendedReason: 'Pago pendiente de marzo', onlineStoreEnabled: false, branches: [], owner: { id: 'u1' } });
  });
});
