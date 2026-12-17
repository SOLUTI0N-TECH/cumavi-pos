import { ApiError, type AuthUser } from '@cumavi-pos/api-client';

import { MARKER_COOKIE } from '@/shared/session-routes';
import {
  type AdminSession,
  NOT_SUPERADMIN,
  PLATFORM_PERMISSIONS,
  type SuperAdmin,
} from '../domain/admin-session';
import type { AuthRepository } from '../domain/auth-repository';

export interface DemoAdmin {
  user: AuthUser & { email: string };
  admin: SuperAdmin;
}

/** Password of every demo account. */
export const DEMO_PASSWORD = 'Demo1234';

/** Demo members of the Cumavi team. Any other email is "not a superadmin". */
export const DEMO_ADMINS: DemoAdmin[] = [
  {
    user: { id: 'admin-1', displayName: 'Ana Vargas', phone: '+59170000001', email: 'ana@cumavi.test' },
    admin: { role: { id: 'super-role-admin', name: 'Administrador de plataforma' }, permissions: [...PLATFORM_PERMISSIONS] },
  },
  {
    user: { id: 'admin-2', displayName: 'Luis Torrez', phone: '+59170000002', email: 'luis@cumavi.test' },
    admin: {
      role: { id: 'super-role-support', name: 'Soporte' },
      permissions: ['platform.businesses.view', 'platform.users.view', 'platform.metrics.view', 'platform.audit.view', 'platform.subscriptions.view'],
    },
  },
];

const STORAGE_KEY = 'cumavi.admin.mock-session';
const MOCK_TOKEN = 'mock-admin-token';

export class MockAuthRepository implements AuthRepository {
  constructor(private readonly storage: Storage = window.localStorage) {}

  async loadSession(): Promise<AdminSession> {
    const email = this.read();
    if (!email) throw new ApiError({ status: 401, code: 'unauthenticated', message: 'No demo session' });
    return sessionFor(email);
  }

  async signInWithPassword(email: string, password: string): Promise<AdminSession> {
    if (password !== DEMO_PASSWORD) throw new ApiError({ status: 401, code: 'invalidCredentials', message: 'Invalid credentials' });
    const session = sessionFor(email);
    this.write(session.user.email ?? email);
    return session;
  }

  async changePassword(accessToken: string, currentPassword: string): Promise<AdminSession> {
    const email = this.read();
    if (!email || accessToken !== MOCK_TOKEN) throw new ApiError({ status: 401, code: 'unauthenticated', message: 'No demo session' });
    if (currentPassword !== DEMO_PASSWORD) {
      throw new ApiError({ status: 422, code: 'currentPasswordInvalid', message: 'Current password invalid' });
    }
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
    setMarkerCookie(true);
  }
}

function sessionFor(email: string): AdminSession {
  const wanted = email.trim().toLowerCase();
  const demo = DEMO_ADMINS.find((account) => account.user.email === wanted);
  if (!demo) throw new ApiError({ status: 403, code: NOT_SUPERADMIN, message: 'Not a superadmin' });
  return { accessToken: MOCK_TOKEN, user: demo.user, admin: demo.admin };
}

function setMarkerCookie(signedIn: boolean): void {
  const maxAge = signedIn ? 60 * 60 * 24 * 60 : 0;
  document.cookie = `${MARKER_COOKIE.name}=${signedIn ? '1' : ''}; Path=${MARKER_COOKIE.path}; Max-Age=${maxAge}; SameSite=Lax`;
}
