import { createSessionHandlers, type SessionHandlers } from '@cumavi-pos/api-client/server';

import { panelApiUrl, withApiVersion } from './csp';
import { PANEL_MARKER_COOKIE, PANEL_REFRESH_COOKIE } from './session-routes';

let handlers: SessionHandlers | undefined;

/** Session route handlers of /panel/api/session (server only). */
export function panelSessionHandlers(): SessionHandlers {
  handlers ??= createSessionHandlers({
    apiUrl: process.env.CUMAVI_API_URL ? withApiVersion(process.env.CUMAVI_API_URL) : panelApiUrl(),
    refreshCookie: PANEL_REFRESH_COOKIE,
    markerCookie: PANEL_MARKER_COOKIE,
    secureCookies: process.env.NODE_ENV === 'production',
    devAuthEnabled: process.env.NEXT_PUBLIC_DEV_AUTH === 'true',
    allowedOrigins: process.env.NEXT_PUBLIC_SITE_URL ? [new URL(process.env.NEXT_PUBLIC_SITE_URL).origin] : [],
    appVersion: 'panel-web',
  });
  return handlers;
}
