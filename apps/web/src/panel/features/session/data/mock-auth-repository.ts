import { ApiError, type SignedInSession } from '@cumavi-pos/api-client';

import { PANEL_MARKER_COOKIE } from '@/panel/shared/session-routes';
import type { AuthRepository } from '../domain/auth-repository';
import { passwordProblem } from '../domain/password';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from './demo-accounts';

const STORAGE_KEY = 'cumavi.panel.mock-session';
const MOCK_TOKEN = 'mock-access-token';

/**
 * Demo sessions kept in the browser. The demo accounts use the backend
 * seeder's emails and password; any other email signs in as a person without
 * businesses, to see the empty state.
 */
export class MockAuthRepository implements AuthRepository {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async loadSession(): Promise<SignedInSession> {
    const email = this.read();
    if (!email) throw new ApiError({ status: 401, code: 'unauthenticated', message: 'No demo session' });
    return sessionFor(email);
  }

  async signInWithPassword(email: string, password: string): Promise<SignedInSession> {
    const normalized = email.trim().toLowerCase();
    const isDemo = DEMO_ACCOUNTS.some((demo) => demo.user.email === normalized);
    if (isDemo && password !== DEMO_PASSWORD) {
      throw new ApiError({ status: 401, code: 'invalidCredentials', message: 'Invalid email or password' });
    }
    this.write(normalized);
    return sessionFor(normalized);
  }

  async changePassword(_accessToken: string, currentPassword: string, newPassword: string): Promise<SignedInSession> {
    const email = this.read();
    if (!email) throw new ApiError({ status: 401, code: 'unauthenticated', message: 'No demo session' });
    // The demo accounts keep their password: only the rules are checked.
    if (currentPassword !== DEMO_PASSWORD) {
      throw new ApiError({ status: 422, code: 'currentPasswordInvalid', message: 'Current password is not correct' });
    }
    const problem = passwordProblem(newPassword);
    if (problem) throw new ApiError({ status: 422, code: problem, message: problem });
    return sessionFor(email);
  }

  async renew(): Promise<string | null> {
    return this.read() ? MOCK_TOKEN : null;
  }

  async signOut(): Promise<void> {
    try {
      this.storage.removeItem(STORAGE_KEY);
    } catch {
      // Storage blocked: nothing was saved either.
    }
    setMarkerCookie(false);
  }

  private read(): string | null {
    try {
      return this.storage.getItem(STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private write(email: string): void {
    try {
      this.storage.setItem(STORAGE_KEY, email);
    } catch {
      // Private mode: the demo session lasts until the page is reloaded.
    }
    // In API mode the session route sets this cookie; here the browser does.
    setMarkerCookie(true);
  }
}

function sessionFor(email: string): SignedInSession {
  const account = DEMO_ACCOUNTS.find((demo) => demo.user.email === email);
  return {
    accessToken: MOCK_TOKEN,
    user: account?.user ?? {
      id: `user-${email}`,
      displayName: 'Persona sin negocio',
      phone: null,
      email,
    },
    memberships: account?.memberships ?? [],
  };
}

function setMarkerCookie(signedIn: boolean): void {
  const maxAge = signedIn ? 60 * 60 * 24 * 60 : 0;
  document.cookie = `${PANEL_MARKER_COOKIE.name}=${signedIn ? '1' : ''}; Path=${PANEL_MARKER_COOKIE.path}; Max-Age=${maxAge}; SameSite=Lax`;
}
