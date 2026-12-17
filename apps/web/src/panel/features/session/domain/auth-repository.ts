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
  /** Email and password, the same account as in the POS app (`POST /v1/auth/login`). */
  signInWithPassword(email: string, password: string): Promise<SignedInSession>;
  /**
   * New password (`PUT /v1/me/password`): the backend closes every session of
   * the person and returns a new one for this browser.
   */
  changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<SignedInSession>;
  /** New access token, or null when the session is gone. */
  renew(): Promise<string | null>;
  signOut(accessToken: string | null): Promise<void>;
}
