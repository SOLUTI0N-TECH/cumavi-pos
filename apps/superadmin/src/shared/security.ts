/** Backend URL when NEXT_PUBLIC_API_URL is not set (local backend). */
export const DEFAULT_API_URL = 'http://localhost:3333/v1';

/** Backend base URL with `/v1`, the same for the browser, the CSP and the session routes. */
export function apiUrl(): string {
  return process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL;
}

export function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Content Security Policy of every superadmin page: only scripts with this
 * request's nonce run (plus what they load, for Google sign-in), and the app
 * cannot be framed. Same policy as the business panel (docs/paneles/README.md §7).
 */
export function buildCsp({
  nonce,
  isDev,
  apiOrigin,
}: {
  nonce: string;
  isDev: boolean;
  apiOrigin: string | null;
}): string {
  const connect = ["'self'", apiOrigin, 'https://*.googleapis.com', isDev ? 'ws:' : null];
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Radix positions popovers with inline styles; styles cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src ${connect.filter(Boolean).join(' ')}`,
    'frame-src https://*.firebaseapp.com https://www.google.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}
