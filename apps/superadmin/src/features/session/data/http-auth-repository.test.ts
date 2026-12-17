import { afterEach, describe, expect, it, vi } from 'vitest';

import { BACKEND_SUPERADMIN, NOT_SUPERADMIN } from '../domain/admin-session';
import { HttpAuthRepository } from './http-auth-repository';

const user = { id: 'u1', displayName: 'Superadmin Cumavi', email: 'admin@cumavi.test', phone: null };

/** Answers by path, with the backend's envelope. */
function backend(routes: Record<string, number>) {
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname;
    const status = routes[path] ?? 404;
    const body = status < 300 ? { ok: true, statusCode: status, data: path === '/v1/me' ? user : { items: [], total: 0 } } : { ok: false, statusCode: status, code: status === 403 ? 'permissionDenied' : 'notFound' };
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => vi.unstubAllGlobals());

describe('superadmin session on the backend', () => {
  const repository = new HttpAuthRepository('http://api.test/v1', () => 'install-1');

  it('without /admin/me, a platform route tells a superadmin apart and grants the backend role', async () => {
    const fetch = backend({ '/v1/me': 200, '/v1/admin/businesses': 200 });
    const session = await repository.loadSession('token');
    expect(session.admin).toEqual(BACKEND_SUPERADMIN);
    expect(fetch.mock.calls.map(([url]) => new URL(String(url)).pathname)).toEqual(['/v1/me', '/v1/admin/me', '/v1/admin/businesses']);
  });

  it('turns a 403 of the platform route into notSuperadmin', async () => {
    backend({ '/v1/me': 200, '/v1/admin/businesses': 403 });
    await expect(repository.loadSession('token')).rejects.toMatchObject({ status: 403, code: NOT_SUPERADMIN });
  });
});
