import type { SignedInSession } from '@cumavi-pos/api-client';

/**
 * Sign-in and session of the panel. The HTTP implementation talks to the
 * panel's own session routes (refresh token in an HttpOnly cookie); the mock
 * one keeps a demo account in the browser.
 */
export interface AuthRepository {
  /**
   * Profile and memberships for an access token, after a page load. The token
   * comes from `renew()`, which the session layer runs once for all tabs.
   */
  loadSession(accessToken: string): Promise<SignedInSession>;
  /** Phone without SMS: `POST /v1/auth/dev` (development) or a demo account. */
  signInWithDevPhone(phone: string): Promise<SignedInSession>;
  /** Firebase ID token from Google or SMS. */
  signInWithIdToken(idToken: string): Promise<SignedInSession>;
  /** New access token, or null when the session is gone. */
  renew(): Promise<string | null>;
  signOut(accessToken: string | null): Promise<void>;
}
