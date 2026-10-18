import type { Page } from '@cumavi-pos/api-client';

// Shapes of /v1/admin/users. Proposed in docs/paneles/panel-plataforma.md §7
// (BP5 extends them for the detail page in A2).

export type SignInMethod = 'phone' | 'google.com' | 'password';

export interface AdminUserMembership {
  businessId: string;
  businessName: string;
  roleName: string;
  isOwner: boolean;
}

export interface AdminUser {
  id: string;
  displayName: string;
  phone: string | null;
  email: string | null;
  isActive: boolean;
  signInMethods: SignInMethod[];
  memberships: AdminUserMembership[];
  createdAt: string;
  lastLoginAt: string | null;
}

export type UserStatusFilter = 'active' | 'inactive';

export interface UserQuery {
  q?: string;
  status?: UserStatusFilter;
  page: number;
  limit: number;
}

export interface AdminUserIdentity {
  method: SignInMethod;
  /** Phone in E.164 or the Google email. */
  identifier: string;
  linkedAt: string;
}

export type DevicePlatform = 'android' | 'ios' | 'web';

export interface AdminUserDevice {
  id: string;
  platform: DevicePlatform;
  /** `Samsung Galaxy A14`, `Chrome en Windows`. */
  name: string;
  appVersion: string | null;
  lastSeenAt: string;
}

/** BP5: `GET /v1/admin/users/{id}`. */
export interface AdminUserDetail extends AdminUser {
  identities: AdminUserIdentity[];
  devices: AdminUserDevice[];
  /** Refresh token families still valid. */
  activeSessions: number;
  deactivatedAt: string | null;
  deactivatedReason: string | null;
}

export interface UsersRepository {
  list(query: UserQuery): Promise<Page<AdminUser>>;
  get(id: string): Promise<AdminUserDetail>;
  /** AUT-R4: an inactive user cannot use the API nor renew a session. */
  setActive(id: string, isActive: boolean, reason?: string): Promise<void>;
  /** BP5: revokes every session of the user (all refresh token families). */
  signOutAll(id: string, reason: string): Promise<void>;
}

/** Key of the label of a sign-in method (`google.com` would nest in the messages). */
export function signInMethodKey(method: SignInMethod): 'phone' | 'google' | 'email' {
  return method === 'google.com' ? 'google' : method === 'password' ? 'email' : 'phone';
}
