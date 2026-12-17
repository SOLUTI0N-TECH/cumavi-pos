// Paths and cookies of the superadmin session. Own domain and cookie names,
// separate from the business panel (ADM-R3).

export const HOME_PATH = '/';
export const SIGN_IN_PATH = '/ingresar';

export const SESSION_ROUTES = {
  signIn: '/api/session',
  renew: '/api/session/refresh',
  signOut: '/api/session/logout',
  changePassword: '/api/session/password',
} as const;

/** HttpOnly cookie with the refresh token; only sent to the session routes. */
export const REFRESH_COOKIE = { name: 'cumavi_admin_rt', path: '/api/session' } as const;

/** Data-less cookie that only tells `proxy.ts` a session exists. */
export const MARKER_COOKIE = { name: 'cumavi_admin_signed_in', path: '/' } as const;

/** Where to go after signing in: only paths of this app. */
export function safeNextPath(next: string | null | undefined): string {
  return next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith(SIGN_IN_PATH)
    ? next
    : HOME_PATH;
}
