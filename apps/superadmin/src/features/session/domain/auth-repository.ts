import type { AdminSession } from './admin-session';

/**
 * Sign-in of the Cumavi team. Every method that returns a session has checked
 * `GET /v1/admin/me` and throws `notSuperadmin` for other accounts.
 */
export interface AuthRepository {
  loadSession(accessToken: string): Promise<AdminSession>;
  signInWithDevPhone(phone: string): Promise<AdminSession>;
  signInWithIdToken(idToken: string): Promise<AdminSession>;
  /** New access token, or null when the session is gone. */
  renew(): Promise<string | null>;
  signOut(accessToken: string | null): Promise<void>;
}
