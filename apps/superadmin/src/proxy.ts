import { type NextRequest, NextResponse } from 'next/server';

import { apiUrl, buildCsp, originOf } from '@/shared/security';
import { MARKER_COOKIE, SIGN_IN_PATH } from '@/shared/session-routes';

const apiOrigin = originOf(apiUrl());

/**
 * Every page: send people without a session to sign in, and give the page a
 * fresh CSP nonce. The API routes check the request origin themselves.
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith('/api/')) return NextResponse.next();

  // Optimistic check only: the marker cookie has no data, the API decides.
  const signedIn = request.cookies.get(MARKER_COOKIE.name)?.value === '1';
  if (!signedIn && !pathname.startsWith(SIGN_IN_PATH)) {
    const signIn = request.nextUrl.clone();
    signIn.pathname = SIGN_IN_PATH;
    signIn.search = pathname === '/' ? '' : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(signIn);
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp({ nonce, isDev: process.env.NODE_ENV === 'development', apiOrigin });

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
  matcher: [
    // Everything except Next's static files, the icon and robots.txt.
    '/((?!_next/static|_next/image|favicon.ico|robots.txt).*)',
  ],
};
