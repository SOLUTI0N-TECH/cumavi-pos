import { ApiError, type SignedInSession } from '@cumavi-pos/api-client';

import { PANEL_MARKER_COOKIE } from '@/panel/shared/session-routes';
import type { AuthRepository } from '../domain/auth-repository';
import { DEMO_ACCOUNTS } from './demo-accounts';

const STORAGE_KEY = 'cumavi.panel.mock-session';
const MOCK_TOKEN = 'mock-access-token';

/**
 * Demo sessions kept in the browser. A phone that is not a demo account signs
 * in as a person without businesses, to see the empty state.
 */
export class MockAuthRepository implements AuthRepository {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async loadSession(): Promise<SignedInSession> {
    const phone = this.read();
    if (!phone) throw new ApiError({ status: 401, code: 'unauthenticated', message: 'No demo session' });
    return sessionFor(phone);
  }

  async signInWithDevPhone(phone: string): Promise<SignedInSession> {
    this.write(phone);
    return sessionFor(phone);
  }

  async signInWithIdToken(): Promise<SignedInSession> {
    throw new ApiError({ status: 503, code: 'authUnavailable', message: 'Firebase is not used with mock data' });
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

  private write(phone: string): void {
    try {
      this.storage.setItem(STORAGE_KEY, phone);
    } catch {
      // Private mode: the demo session lasts until the page is reloaded.
    }
    // In API mode the session route sets this cookie; here the browser does.
    setMarkerCookie(true);
  }
}

function sessionFor(phone: string): SignedInSession {
  const account = DEMO_ACCOUNTS.find((demo) => demo.phone === phone);
  return {
    accessToken: MOCK_TOKEN,
    user: account?.user ?? {
      id: `user-${phone}`,
      displayName: 'Persona sin negocio',
      phone: `+591${phone}`,
      email: null,
    },
    memberships: account?.memberships ?? [],
  };
}

function setMarkerCookie(signedIn: boolean): void {
  const maxAge = signedIn ? 60 * 60 * 24 * 60 : 0;
  document.cookie = `${PANEL_MARKER_COOKIE.name}=${signedIn ? '1' : ''}; Path=${PANEL_MARKER_COOKIE.path}; Max-Age=${maxAge}; SameSite=Lax`;
}
