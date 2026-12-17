import {
  ApiError,
  type AuthUser,
  createApiClient,
  type RenewedSession,
  type SignedInSession,
  unwrapEnvelope,
} from '@cumavi-pos/api-client';

import { SESSION_ROUTES } from '@/shared/session-routes';
import { type AdminSession, BACKEND_SUPERADMIN, NOT_SUPERADMIN, type SuperAdmin } from '../domain/admin-session';
import type { AuthRepository } from '../domain/auth-repository';

/** Session against the backend through this app's route handlers (HttpOnly refresh cookie). */
export class HttpAuthRepository implements AuthRepository {
  constructor(
    private readonly apiUrl: string,
    private readonly installationId: () => string,
  ) {}

  async loadSession(accessToken: string): Promise<AdminSession> {
    const user = await this.api(accessToken).get<AuthUser>('/me');
    return { accessToken, user, admin: await this.superAdmin(accessToken) };
  }

  async signInWithPassword(email: string, password: string): Promise<AdminSession> {
    const session = await this.post<SignedInSession>(SESSION_ROUTES.signIn, {
      email,
      password,
      installationId: this.installationId(),
    });
    try {
      return { accessToken: session.accessToken, user: session.user, admin: await this.superAdmin(session.accessToken) };
    } catch (error) {
      // Not part of the team: do not leave a session behind.
      await this.signOut(session.accessToken).catch(() => undefined);
      throw error;
    }
  }

  async changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<AdminSession> {
    const session = await this.post<SignedInSession>(SESSION_ROUTES.changePassword, { currentPassword, newPassword }, accessToken);
    return { accessToken: session.accessToken, user: session.user, admin: await this.superAdmin(session.accessToken) };
  }

  async renew(): Promise<string | null> {
    try {
      const { accessToken } = await this.post<RenewedSession>(SESSION_ROUTES.renew, {});
      return accessToken;
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  }

  async signOut(accessToken: string | null): Promise<void> {
    await fetch(SESSION_ROUTES.signOut, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      credentials: 'same-origin',
    });
  }

  /**
   * Role and permissions from `GET /v1/admin/me` (BP1). While the backend does
   * not have it (404), a platform route tells whether the account is in the
   * team, and the backend's only role has every platform permission it knows.
   */
  private async superAdmin(accessToken: string): Promise<SuperAdmin> {
    const api = this.api(accessToken);
    try {
      return await api.get<SuperAdmin>('/admin/me');
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) throw notSuperadminFor(error);
    }
    try {
      await api.get('/admin/businesses', { query: { page: 1, limit: 1 } });
    } catch (error) {
      throw notSuperadminFor(error);
    }
    return BACKEND_SUPERADMIN;
  }

  private api(accessToken: string) {
    return createApiClient({ baseUrl: this.apiUrl, getAccessToken: () => accessToken });
  }

  private async post<T>(path: string, body: unknown, accessToken?: string): Promise<T> {
    let response: Response;
    try {
      response = await fetch(path, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          ...(accessToken && { Authorization: `Bearer ${accessToken}` }),
        },
        body: JSON.stringify(body),
        credentials: 'same-origin',
      });
    } catch (error) {
      throw new ApiError({ status: 0, code: 'networkError', message: String(error) });
    }
    const text = await response.text();
    let json: unknown;
    try {
      json = text ? JSON.parse(text) : undefined;
    } catch {
      json = undefined;
    }
    return unwrapEnvelope<T>(response.status, json);
  }
}

/** 403 from a platform route: a valid account outside the Cumavi team. */
function notSuperadminFor(error: unknown): unknown {
  return error instanceof ApiError && error.status === 403
    ? new ApiError({ status: 403, code: NOT_SUPERADMIN, message: 'Not a superadmin' })
    : error;
}
