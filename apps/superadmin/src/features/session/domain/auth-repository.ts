import type { AdminSession } from './admin-session';

/**
 * Sign-in of the Cumavi team. Every method that returns a session has checked
 * that the account is a superadmin and throws `notSuperadmin` for other accounts.
 */
export interface AuthRepository {
  loadSession(accessToken: string): Promise<AdminSession>;
  /** Email and password (`POST /v1/auth/login`), the same accounts as the POS app. */
  signInWithPassword(email: string, password: string): Promise<AdminSession>;
  /** New password (`PUT /v1/me/password`): the backend closes every session and returns a new one. */
  changePassword(accessToken: string, currentPassword: string, newPassword: string): Promise<AdminSession>;
  /** New access token, or null when the session is gone. */
  renew(): Promise<string | null>;
  signOut(accessToken: string | null): Promise<void>;
}
