import { createSessionHandlers, type SessionHandlers } from '@cumavi-pos/api-client/server';

import { apiUrl, withApiVersion } from './security';
import { MARKER_COOKIE, REFRESH_COOKIE } from './session-routes';

let handlers: SessionHandlers | undefined;

/** Session route handlers of /api/session (server only). */
export function sessionHandlers(): SessionHandlers {
  handlers ??= createSessionHandlers({
    apiUrl: process.env.CUMAVI_API_URL ? withApiVersion(process.env.CUMAVI_API_URL) : apiUrl(),
    refreshCookie: REFRESH_COOKIE,
    markerCookie: MARKER_COOKIE,
    secureCookies: process.env.NODE_ENV === 'production',
    devAuthEnabled: process.env.NEXT_PUBLIC_DEV_AUTH === 'true',
    allowedOrigins: process.env.NEXT_PUBLIC_SITE_URL ? [new URL(process.env.NEXT_PUBLIC_SITE_URL).origin] : [],
    appVersion: 'superadmin-web',
  });
  return handlers;
}
