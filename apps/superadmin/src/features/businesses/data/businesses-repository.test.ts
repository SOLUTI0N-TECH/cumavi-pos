import { type ApiClient, createApiClient } from '@cumavi-pos/api-client';
import { describe, expect, it, vi } from 'vitest';

import { formatPhone, matchesSearch, whatsappUrl } from '@/shared/search';
import { isValidReason } from '../domain/admin-business';
import { demoBusinesses } from './demo-businesses';
import { HttpBusinessesRepository } from './http-businesses-repository';
import { MockBusinessesRepository } from './mock-businesses-repository';

const noDelay = async () => {};

describe('MockBusinessesRepository', () => {
  it('searches by name, owner phone or city, ignoring case and accents', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay);

    const byName = await repository.list({ q: 'ferreteria', page: 1, limit: 20 });
    expect(byName.items.map((business) => business.slug)).toEqual(['ferreteria-el-tornillo']);

    const byPhone = await repository.list({ q: '76543210', page: 1, limit: 20 });
    expect(byPhone.total).toBe(2);

    const byCity = await repository.list({ q: 'POTOSI', page: 1, limit: 20 });
    expect(byCity.items[0]?.name).toBe('Librería El Estudiante');
  });

  it('filters by status and pages the newest first', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay);

    const suspended = await repository.list({ status: 'suspended', page: 1, limit: 20 });
    expect(suspended.items.every((business) => business.status === 'suspended')).toBe(true);

    const first = await repository.list({ page: 1, limit: 5 });
    const second = await repository.list({ page: 2, limit: 5 });
    expect(first.items).toHaveLength(5);
    expect(first.total).toBe(18);
    expect(first.items[0]!.createdAt >= first.items[4]!.createdAt).toBe(true);
    expect(second.items[0]!.id).not.toBe(first.items[0]!.id);
  });

  it('suspends with a reason and reactivates, updating the totals', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay);
    const before = await repository.totals();

    await repository.suspend('business-tornillo', '  Pedidos falsos reportados  ');
    const suspended = await repository.get('business-tornillo');
    expect(suspended.status).toBe('suspended');
    expect(suspended.suspendedReason).toBe('Pedidos falsos reportados');
    expect((await repository.totals()).suspended).toBe(before.suspended + 1);

    await repository.reactivate('business-tornillo');
    const active = await repository.get('business-tornillo');
    expect(active.status).toBe('active');
    expect(active.suspendedReason).toBeNull();
  });

  it('answers businessNotFound for an unknown id', async () => {
    const repository = new MockBusinessesRepository(demoBusinesses(), noDelay);
    await expect(repository.get('nope')).rejects.toMatchObject({ code: 'businessNotFound', status: 404 });
  });
});

describe('HttpBusinessesRepository', () => {
  function apiReturning(total: number) {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(
      async () =>
        new Response(
          JSON.stringify({ ok: true, statusCode: 200, message: 'OK', data: { items: [], total, page: 1, limit: 1 } }),
        ),
    );
    const api: ApiClient = createApiClient({ baseUrl: 'https://api.test/v1', getAccessToken: () => 't', fetch });
    return { api, fetch };
  }

  it('maps the filters to query parameters', async () => {
    const { api, fetch } = apiReturning(0);
    await new HttpBusinessesRepository(api).list({ q: 'kanta', status: 'active', page: 2, limit: 20 });
    expect(fetch.mock.calls[0]![0]).toBe('https://api.test/v1/admin/businesses?q=kanta&status=active&page=2&limit=20');
  });

  it('reads the totals from one small page per status', async () => {
    const { api, fetch } = apiReturning(7);
    const totals = await new HttpBusinessesRepository(api).totals();
    expect(totals).toEqual({ all: 7, active: 7, suspended: 7, closed: 7 });
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe('helpers', () => {
  it('asks for a real reason (ADM-R2)', () => {
    expect(isValidReason('spam')).toBe(false);
    expect(isValidReason('   Pedidos falsos   ')).toBe(true);
  });

  it('matches without accents and builds WhatsApp links', () => {
    expect(matchesSearch('salteneria', ['Salteñería Don Pepe'])).toBe(true);
    expect(matchesSearch('', ['x'])).toBe(true);
    expect(whatsappUrl('+591 7654 3210')).toBe('https://wa.me/59176543210');
    expect(whatsappUrl(null)).toBeNull();
    expect(formatPhone('+59176543210')).toBe('+591 7654 3210');
    expect(formatPhone('+15551234')).toBe('+15551234');
  });
});
