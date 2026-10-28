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
  phone: string;
  user: AuthUser;
  admin: SuperAdmin;
}

/** Demo members of the Cumavi team. Any other phone is "not a superadmin". */
export const DEMO_ADMINS: DemoAdmin[] = [
  {
    phone: '70000001',
    user: { id: 'admin-1', displayName: 'Ana Vargas', phone: '+59170000001', email: 'ana@cumavi.test' },
    admin: { role: { id: 'super-role-admin', name: 'Administrador de plataforma' }, permissions: [...PLATFORM_PERMISSIONS] },
  },
  {
    phone: '70000002',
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
    const phone = this.read();
    if (!phone) throw new ApiError({ status: 401, code: 'unauthenticated', message: 'No demo session' });
    return sessionFor(phone);
  }

  async signInWithDevPhone(phone: string): Promise<AdminSession> {
    const session = sessionFor(phone);
    this.write(phone);
    return session;
  }

  async signInWithIdToken(): Promise<AdminSession> {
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
    setMarkerCookie(true);
  }
}

function sessionFor(phone: string): AdminSession {
  const demo = DEMO_ADMINS.find((account) => account.phone === phone);
  if (!demo) throw new ApiError({ status: 403, code: NOT_SUPERADMIN, message: 'Not a superadmin' });
  return { accessToken: MOCK_TOKEN, user: demo.user, admin: demo.admin };
}

function setMarkerCookie(signedIn: boolean): void {
  const maxAge = signedIn ? 60 * 60 * 24 * 60 : 0;
  document.cookie = `${MARKER_COOKIE.name}=${signedIn ? '1' : ''}; Path=${MARKER_COOKIE.path}; Max-Age=${maxAge}; SameSite=Lax`;
}
