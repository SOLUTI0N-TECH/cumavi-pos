// Shapes of /v1/auth/* and /v1/me/* (docs/modulos/auth-y-negocio.md §7).
// Written by hand from the docs; replace with the types generated from the
// backend's Swagger once it publishes them (`pnpm generate:types`).

export interface AuthUser {
  id: string;
  displayName: string;
  phone: string | null;
  email: string | null;
  avatarUrl?: string | null;
  /** Temporary password (set by the owner or the superadmin): it must be changed. */
  mustChangePassword?: boolean;
}

export type BusinessStatus = 'active' | 'suspended' | 'closed';

export interface MembershipBusiness {
  id: string;
  slug: string;
  name: string;
  status: BusinessStatus;
  logoUrl?: string | null;
}

export interface MembershipBranch {
  id: string;
  name: string;
  code: string;
}

/** What a person can do in one business: role, permissions and branches. */
export interface Membership {
  id: string;
  business: MembershipBusiness;
  role: { id: string; name: string };
  /** Permission keys such as `sale.cancel` (docs/modulos/roles.md). */
  permissions: string[];
  /** Branches this member may use; every branch when `allBranches`. */
  branches: MembershipBranch[];
  allBranches?: boolean;
  isOwner: boolean;
}

/** Body of a successful sign-in, as the panels' session route returns it. */
export interface SignedInSession {
  accessToken: string;
  user: AuthUser;
  memberships: Membership[];
}

/** Body of a successful renewal: only a new access token. */
export interface RenewedSession {
  accessToken: string;
}

/** Tokens and profile returned by the backend on /auth/login. */
export interface BackendAuthResponse extends SignedInSession {
  refreshToken: string;
}

/** Tokens returned by the backend on /auth/refresh. */
export interface BackendRefreshResponse {
  accessToken: string;
  refreshToken: string;
}
