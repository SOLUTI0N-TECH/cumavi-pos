import { describe, expect, it, vi } from 'vitest';

import { type SessionHandlersConfig, createSessionHandlers } from './session-handlers';

const SITE = 'https://cumavi.test';

function config(fetch: typeof globalThis.fetch, overrides: Partial<SessionHandlersConfig> = {}) {
  return {
    apiUrl: 'https://api.test/v1',
    refreshCookie: { name: 'panel_rt', path: '/panel/api/session' },
    markerCookie: { name: 'panel_signed_in', path: '/panel' },
    secureCookies: true,
    fetch,
    ...overrides,
  } satisfies SessionHandlersConfig;
}

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${SITE}${path}`, {
    method: 'POST',
    headers: { Origin: SITE, 'Sec-Fetch-Site': 'same-origin', ...headers },
    body: JSON.stringify(body),
  });
}

const backendOk = (data: unknown) =>
  new Response(JSON.stringify({ ok: true, statusCode: 200, message: 'OK', data }), { status: 200 });
const backendFail = (status: number, code: string) =>
  new Response(JSON.stringify({ ok: false, statusCode: status, code, message: code }), { status });

const auth = {
  accessToken: 'access-1',
  refreshToken: 'refresh-1',
  user: { id: 'u1', displayName: 'Carla Mamani', phone: '76543210', email: 'duena@illimani.test' },
  memberships: [],
};

describe('signIn', () => {
  const INSTALLATION = '0193a1b2-c3d4-7e5f-8a9b-0c1d2e3f4a5b';

  it('keeps the refresh token in an HttpOnly cookie and returns only the access token', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(backendOk(auth));
    const handlers = createSessionHandlers(config(fetch));

    const response = await handlers.signIn(
      post('/panel/api/session', {
        email: ' duena@illimani.test ',
        password: 'Demo1234',
        installationId: INSTALLATION,
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data).toEqual({ accessToken: 'access-1', user: auth.user, memberships: [] });
    expect(JSON.stringify(body)).not.toContain('refresh-1');

    const cookies = response.headers.getSetCookie();
    expect(cookies[0]).toBe(
      'panel_rt=refresh-1; Path=/panel/api/session; Max-Age=5184000; SameSite=Strict; HttpOnly; Secure',
    );
    expect(cookies[1]).toBe('panel_signed_in=1; Path=/panel; Max-Age=5184000; SameSite=Lax; Secure');

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.test/v1/auth/login');
    expect(JSON.parse(String(init?.body))).toEqual({
      email: 'duena@illimani.test',
      password: 'Demo1234',
      device: { installationId: INSTALLATION, platform: 'web', appVersion: 'web' },
    });
  });

  it('leaves the device out when the installation id is not valid for the backend', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(backendOk(auth));
    await createSessionHandlers(config(fetch)).signIn(
      post('/panel/api/session', { email: 'duena@illimani.test', password: 'Demo1234', installationId: 'short' }),
    );
    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).not.toHaveProperty('device');
  });

  it('rejects requests from other sites', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const handlers = createSessionHandlers(config(fetch));

    const response = await handlers.signIn(
      post(
        '/panel/api/session',
        { email: 'duena@illimani.test', password: 'Demo1234' },
        { Origin: 'https://evil.test', 'Sec-Fetch-Site': 'cross-site' },
      ),
    );

    expect(response.status).toBe(403);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('asks for both the email and the password', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const handlers = createSessionHandlers(config(fetch));

    for (const body of [{ email: 'duena@illimani.test' }, { password: 'Demo1234' }, { email: '  ', password: 'x' }, null]) {
      const response = await handlers.signIn(post('/panel/api/session', body));
      expect(response.status).toBe(422);
      expect((await response.json()).code).toBe('validationFailed');
    }
    expect(fetch).not.toHaveBeenCalled();
  });

  it('passes the backend error code through', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(backendFail(401, 'invalidCredentials'));
    const response = await createSessionHandlers(config(fetch)).signIn(
      post('/panel/api/session', { email: 'duena@illimani.test', password: 'wrong' }),
    );
    expect(response.status).toBe(401);
    expect((await response.json()).code).toBe('invalidCredentials');
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe('renew', () => {
  it('rotates the refresh cookie', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(backendOk({ accessToken: 'access-2', refreshToken: 'refresh-2' }));
    const response = await createSessionHandlers(config(fetch)).renew(
      post('/panel/api/session/refresh', {}, { Cookie: 'other=1; panel_rt=refresh-1' }),
    );

    expect((await response.json()).data).toEqual({ accessToken: 'access-2' });
    expect(response.headers.getSetCookie()[0]).toContain('panel_rt=refresh-2;');
    expect(JSON.parse(String(fetch.mock.calls[0]![1]?.body))).toEqual({ refreshToken: 'refresh-1' });
  });

  it('ends the session when there is no cookie or the backend rejects it', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(backendFail(401, 'refreshTokenReused'));
    const handlers = createSessionHandlers(config(fetch));

    const missing = await handlers.renew(post('/panel/api/session/refresh', {}));
    expect(missing.status).toBe(401);
    expect(missing.headers.getSetCookie()[0]).toContain('Max-Age=0');

    const rejected = await handlers.renew(
      post('/panel/api/session/refresh', {}, { Cookie: 'panel_rt=refresh-1' }),
    );
    expect((await rejected.json()).code).toBe('refreshTokenReused');
    expect(rejected.headers.getSetCookie()[1]).toContain('panel_signed_in=; Path=/panel; Max-Age=0');
  });

  it('keeps the session when the backend is unreachable', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError('fetch failed'));
    const response = await createSessionHandlers(config(fetch)).renew(
      post('/panel/api/session/refresh', {}, { Cookie: 'panel_rt=refresh-1' }),
    );
    expect(response.status).toBe(503);
    expect(response.headers.getSetCookie()).toEqual([]);
  });
});

describe('signOut', () => {
  it('signs out in the backend and clears both cookies', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    const response = await createSessionHandlers(config(fetch)).signOut(
      post('/panel/api/session/logout', {}, { Authorization: 'Bearer access-1' }),
    );

    expect(response.status).toBe(204);
    expect(response.headers.getSetCookie()).toHaveLength(2);
    expect(new Headers(fetch.mock.calls[0]![1]?.headers).get('Authorization')).toBe('Bearer access-1');
  });
});

describe('changePassword', () => {
  const body = { currentPassword: 'Temp4567ab', newPassword: 'Nueva2026' };

  it('changes the password with the access token and replaces the refresh cookie', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(
      backendOk({ ...auth, accessToken: 'access-2', refreshToken: 'refresh-2' }),
    );
    const response = await createSessionHandlers(config(fetch)).changePassword(
      post('/panel/api/session/password', body, { Authorization: 'Bearer access-1' }),
    );

    expect(response.status).toBe(200);
    const json = await response.json();
    expect(json.data.accessToken).toBe('access-2');
    expect(JSON.stringify(json)).not.toContain('refresh-2');
    expect(response.headers.getSetCookie()[0]).toContain('panel_rt=refresh-2;');

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.test/v1/me/password');
    expect(init?.method).toBe('PUT');
    expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer access-1');
    expect(JSON.parse(String(init?.body))).toEqual(body);
  });

  it('passes on a wrong current password and keeps the cookies', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(backendFail(422, 'currentPasswordInvalid'));
    const response = await createSessionHandlers(config(fetch)).changePassword(
      post('/panel/api/session/password', body, { Authorization: 'Bearer access-1' }),
    );
    expect(response.status).toBe(422);
    expect((await response.json()).code).toBe('currentPasswordInvalid');
    expect(response.headers.getSetCookie()).toHaveLength(0);
  });

  it('needs a session and both passwords', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const handlers = createSessionHandlers(config(fetch));
    expect((await handlers.changePassword(post('/panel/api/session/password', body))).status).toBe(401);
    const missing = await handlers.changePassword(
      post('/panel/api/session/password', { currentPassword: 'x' }, { Authorization: 'Bearer access-1' }),
    );
    expect(missing.status).toBe(422);
    expect(fetch).not.toHaveBeenCalled();
  });
});
