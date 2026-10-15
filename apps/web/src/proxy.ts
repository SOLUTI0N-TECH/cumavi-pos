import { type NextRequest, NextResponse } from 'next/server';

import { buildPanelCsp, originOf, panelApiUrl } from '@/panel/shared/csp';
import { PANEL_MARKER_COOKIE, PANEL_SIGN_IN_PATH } from '@/panel/shared/session-routes';

const apiOrigin = originOf(panelApiUrl());

/**
 * Runs only on /panel (store pages are static and keep the CSP from
 * next.config.ts). Sends people without a session to sign in, and gives every
 * panel page a fresh CSP nonce.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Session routes answer JSON and check the request origin themselves.
  if (pathname.startsWith('/panel/api/')) return NextResponse.next();

  // Optimistic check only: the marker cookie has no data, the API decides.
  const signedIn = request.cookies.get(PANEL_MARKER_COOKIE.name)?.value === '1';
  if (!signedIn && !pathname.startsWith(PANEL_SIGN_IN_PATH)) {
    const signIn = request.nextUrl.clone();
    signIn.pathname = PANEL_SIGN_IN_PATH;
    signIn.search = `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(signIn);
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buildPanelCsp({ nonce, isDev: process.env.NODE_ENV === 'development', apiOrigin });

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set('Content-Security-Policy', csp);
  response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'same-origin');
  return response;
}

export const config = {
  matcher: ['/panel', '/panel/:path*'],
};
