import {
  ApiError,
  type AuthUser,
  createApiClient,
  type RenewedSession,
  type SignedInSession,
  unwrapEnvelope,
} from '@cumavi-pos/api-client';

import { SESSION_ROUTES } from '@/shared/session-routes';
import { type AdminSession, NOT_SUPERADMIN, type SuperAdmin } from '../domain/admin-session';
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

  signInWithDevPhone(phone: string): Promise<AdminSession> {
    return this.signIn({ devPhone: phone, installationId: this.installationId() });
  }

  signInWithIdToken(idToken: string): Promise<AdminSession> {
    return this.signIn({ idToken, installationId: this.installationId() });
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

  private async signIn(body: Record<string, string>): Promise<AdminSession> {
    const session = await this.post<SignedInSession>(SESSION_ROUTES.signIn, body);
    try {
      return { accessToken: session.accessToken, user: session.user, admin: await this.superAdmin(session.accessToken) };
    } catch (error) {
      // Not part of the team: do not leave a session behind.
      await this.signOut(session.accessToken).catch(() => undefined);
      throw error;
    }
  }

  /** `GET /v1/admin/me`; 403 or 404 mean the account is not a superadmin. */
  private async superAdmin(accessToken: string): Promise<SuperAdmin> {
    try {
      return await this.api(accessToken).get<SuperAdmin>('/admin/me');
    } catch (error) {
      if (error instanceof ApiError && (error.status === 403 || error.status === 404)) {
        throw new ApiError({ status: 403, code: NOT_SUPERADMIN, message: 'Not a superadmin' });
      }
      throw error;
    }
  }

  private api(accessToken: string) {
    return createApiClient({ baseUrl: this.apiUrl, getAccessToken: () => accessToken });
  }

  private async post<T>(path: string, body: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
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
