// Paths and cookies of the panel session (docs/paneles/README.md §6).
// Trailing slashes: the web keeps `trailingSlash: true`.

export const PANEL_HOME_PATH = '/panel/';
export const PANEL_SIGN_IN_PATH = '/panel/ingresar/';

export const PANEL_SESSION_ROUTES = {
  signIn: '/panel/api/session/',
  renew: '/panel/api/session/refresh/',
  signOut: '/panel/api/session/logout/',
  changePassword: '/panel/api/session/password/',
} as const;

/** HttpOnly cookie with the refresh token; only sent to the session routes. */
export const PANEL_REFRESH_COOKIE = { name: 'cumavi_panel_rt', path: '/panel/api/session' } as const;

/** Data-less cookie that only tells `proxy.ts` a session exists. */
export const PANEL_MARKER_COOKIE = { name: 'cumavi_panel_signed_in', path: '/panel' } as const;

/** Where to go after signing in: only panel paths, never another site. */
export function safeNextPath(next: string | null | undefined): string {
  return next && next.startsWith('/panel/') && !next.startsWith('//') ? next : PANEL_HOME_PATH;
}
