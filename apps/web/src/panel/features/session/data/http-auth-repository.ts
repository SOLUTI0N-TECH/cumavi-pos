import {
  ApiError,
  type AuthUser,
  createApiClient,
  type Membership,
  type RenewedSession,
  type SignedInSession,
  unwrapEnvelope,
} from '@cumavi-pos/api-client';

import { PANEL_SESSION_ROUTES } from '@/panel/shared/session-routes';
import type { AuthRepository } from '../domain/auth-repository';

/**
 * Session against the backend through the panel's route handlers, which keep
 * the refresh token in an HttpOnly cookie the browser's scripts never read.
 */
export class HttpAuthRepository implements AuthRepository {
  constructor(
    private readonly apiUrl: string,
    private readonly installationId: () => string,
  ) {}

  async loadSession(accessToken: string): Promise<SignedInSession> {
    const api = createApiClient({ baseUrl: this.apiUrl, getAccessToken: () => accessToken });
    const [user, memberships] = await Promise.all([
      api.get<AuthUser>('/me'),
      api.get<Membership[]>('/me/memberships'),
    ]);
    return { accessToken, user, memberships };
  }

  signInWithPassword(email: string, password: string): Promise<SignedInSession> {
    return this.post<SignedInSession>(PANEL_SESSION_ROUTES.signIn, {
      email,
      password,
      installationId: this.installationId(),
    });
  }

  changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<SignedInSession> {
    return this.post<SignedInSession>(PANEL_SESSION_ROUTES.changePassword, { currentPassword, newPassword }, accessToken);
  }

  async renew(): Promise<string | null> {
    try {
      const { accessToken } = await this.post<RenewedSession>(PANEL_SESSION_ROUTES.renew, {});
      return accessToken;
    } catch (error) {
      // 401: no session or a rejected refresh token. Anything else is kept
      // as an error so a network hiccup does not sign the person out.
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  }

  async signOut(accessToken: string | null): Promise<void> {
    await fetch(PANEL_SESSION_ROUTES.signOut, {
      method: 'POST',
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
      credentials: 'same-origin',
    });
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
    return unwrapEnvelope<T>(response.status, parseJson(await response.text()));
  }
}

function parseJson(text: string): unknown {
  try {
    return text ? JSON.parse(text) : undefined;
  } catch {
    return undefined;
  }
}
