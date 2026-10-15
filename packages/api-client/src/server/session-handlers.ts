import { unwrapEnvelope } from '../envelope';
import { ApiError } from '../errors';
import type {
  BackendAuthResponse,
  BackendRefreshResponse,
  RenewedSession,
  SignedInSession,
} from '../session-types';
import { readCookie, serializeCookie } from './cookies';
import { isSameSiteRequest } from './origin';

const SIXTY_DAYS = 60 * 24 * 60 * 60;

export interface SessionHandlersConfig {
  /** Backend base URL including `/v1`. */
  apiUrl: string;
  /** HttpOnly cookie holding the refresh token; its path is the session routes' path. */
  refreshCookie: { name: string; path: string };
  /**
   * Readable cookie without data that only says "signed in", so `proxy.ts`
   * can redirect to the sign-in page (the refresh cookie never reaches pages).
   */
  markerCookie: { name: string; path: string };
  /** `Secure` cookies; false only on http://localhost. */
  secureCookies: boolean;
  /** Enables `POST /v1/auth/dev` (phone without SMS). Never in production. */
  devAuthEnabled: boolean;
  refreshMaxAgeSeconds?: number;
  /** Extra origins accepted besides the request's own (e.g. behind a proxy). */
  allowedOrigins?: readonly string[];
  appVersion?: string;
  fetch?: typeof fetch;
}

export interface SessionHandlers {
  /** POST `{ idToken | devPhone, installationId }` → `{ accessToken, user, memberships }`. */
  signIn(request: Request): Promise<Response>;
  /** POST → `{ accessToken }`, rotating the refresh cookie. */
  renew(request: Request): Promise<Response>;
  /** POST with `Authorization` → 204, clearing both cookies. */
  signOut(request: Request): Promise<Response>;
}

interface SignInBody {
  idToken?: unknown;
  devPhone?: unknown;
  installationId?: unknown;
}

/**
 * Route handlers that keep the refresh token in an HttpOnly cookie
 * (docs/paneles/README.md §6). The browser only ever sees access tokens.
 */
export function createSessionHandlers(config: SessionHandlersConfig): SessionHandlers {
  const doFetch = config.fetch ?? ((input, init) => fetch(input, init));
  const apiUrl = config.apiUrl.replace(/\/+$/, '');
  const maxAge = config.refreshMaxAgeSeconds ?? SIXTY_DAYS;

  function sessionCookies(refreshToken: string): string[] {
    return [
      serializeCookie(config.refreshCookie.name, refreshToken, {
        path: config.refreshCookie.path,
        maxAge,
        httpOnly: true,
        secure: config.secureCookies,
        sameSite: 'Strict',
      }),
      serializeCookie(config.markerCookie.name, '1', {
        path: config.markerCookie.path,
        maxAge,
        secure: config.secureCookies,
        sameSite: 'Lax',
      }),
    ];
  }

  function clearedCookies(): string[] {
    return [
      serializeCookie(config.refreshCookie.name, '', {
        path: config.refreshCookie.path,
        maxAge: 0,
        httpOnly: true,
        secure: config.secureCookies,
        sameSite: 'Strict',
      }),
      serializeCookie(config.markerCookie.name, '', {
        path: config.markerCookie.path,
        maxAge: 0,
        secure: config.secureCookies,
        sameSite: 'Lax',
      }),
    ];
  }

  async function callApi<T>(path: string, body: unknown, authorization?: string | null): Promise<T> {
    const headers = new Headers({ Accept: 'application/json', 'Content-Type': 'application/json' });
    if (authorization) headers.set('Authorization', authorization);
    let response: Response;
    try {
      response = await doFetch(`${apiUrl}${path}`, {
        method: 'POST',
        headers,
        body: JSON.stringify(body),
        cache: 'no-store',
      });
    } catch (error) {
      throw new ApiError({ status: 503, code: 'networkError', message: String(error) });
    }
    if (response.status === 204) return undefined as T;
    const text = await response.text();
    return unwrapEnvelope<T>(response.status, text ? safeParse(text) : undefined);
  }

  return {
    async signIn(request) {
      if (!isSameSiteRequest(request, config.allowedOrigins)) return forbidden();
      const body = (await request.json().catch(() => ({}))) as SignInBody;
      const installationId = typeof body.installationId === 'string' ? body.installationId : '';

      try {
        let auth: BackendAuthResponse;
        if (typeof body.idToken === 'string' && body.idToken) {
          auth = await callApi<BackendAuthResponse>('/auth/firebase', {
            idToken: body.idToken,
            device: { installationId, platform: 'web', appVersion: config.appVersion ?? 'web' },
          });
        } else if (typeof body.devPhone === 'string' && body.devPhone && config.devAuthEnabled) {
          auth = await callApi<BackendAuthResponse>('/auth/dev', { phone: body.devPhone });
        } else {
          return failure(422, 'validationFailed', 'idToken is required');
        }
        const session: SignedInSession = {
          accessToken: auth.accessToken,
          user: auth.user,
          memberships: auth.memberships,
        };
        return success(200, session, sessionCookies(auth.refreshToken));
      } catch (error) {
        return fromError(error);
      }
    },

    async renew(request) {
      if (!isSameSiteRequest(request, config.allowedOrigins)) return forbidden();
      const refreshToken = readCookie(request.headers.get('cookie'), config.refreshCookie.name);
      if (!refreshToken) {
        return failure(401, 'unauthenticated', 'No session', clearedCookies());
      }
      try {
        const tokens = await callApi<BackendRefreshResponse>('/auth/refresh', { refreshToken });
        const renewed: RenewedSession = { accessToken: tokens.accessToken };
        return success(200, renewed, sessionCookies(tokens.refreshToken));
      } catch (error) {
        // A rejected refresh token ends the session; a network error does not.
        const ended = error instanceof ApiError && error.status === 401;
        return fromError(error, ended ? clearedCookies() : []);
      }
    },

    async signOut(request) {
      if (!isSameSiteRequest(request, config.allowedOrigins)) return forbidden();
      const authorization = request.headers.get('authorization');
      if (authorization) {
        // Best effort: the cookies are cleared even if the backend is unreachable.
        await callApi('/auth/sign-out', {}, authorization).catch(() => undefined);
      }
      return new Response(null, { status: 204, headers: cookieHeaders(clearedCookies()) });
    },
  };
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function cookieHeaders(cookies: string[]): Headers {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  for (const cookie of cookies) headers.append('Set-Cookie', cookie);
  return headers;
}

function success(status: number, data: unknown, cookies: string[]): Response {
  const headers = cookieHeaders(cookies);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify({ ok: true, statusCode: status, message: 'OK', data }), {
    status,
    headers,
  });
}

function failure(status: number, code: string, message: string, cookies: string[] = []): Response {
  const headers = cookieHeaders(cookies);
  headers.set('Content-Type', 'application/json');
  return new Response(JSON.stringify({ ok: false, statusCode: status, code, message }), {
    status,
    headers,
  });
}

function forbidden(): Response {
  return failure(403, 'forbiddenOrigin', 'Cross-site request');
}

function fromError(error: unknown, cookies: string[] = []): Response {
  if (error instanceof ApiError) {
    return failure(error.status || 502, error.code, error.message, cookies);
  }
  return failure(500, 'unknown', String(error), cookies);
}
