/** Backend base URL when NEXT_PUBLIC_API_URL is not set (local `apps/backend`). */
export const DEFAULT_API_URL = 'http://localhost:3000';

/**
 * `/v1` URL of a backend base URL. `NEXT_PUBLIC_API_URL` and `CUMAVI_API_URL`
 * hold the base without `/v1`, as the store and the POS app use them; a value
 * that already ends in `/v1` is accepted too.
 */
export function withApiVersion(baseUrl: string): string {
  return `${baseUrl.replace(/\/+$/, '').replace(/\/v1$/, '')}/v1`;
}

/** Backend URL with `/v1`, the same for the browser, the CSP and the session routes. */
export function panelApiUrl(): string {
  return withApiVersion(process.env.NEXT_PUBLIC_API_URL || DEFAULT_API_URL);
}

export interface PanelCspOptions {
  nonce: string;
  isDev: boolean;
  /** Origin of the backend the browser calls, e.g. `https://api.cumavi.shop`. */
  apiOrigin: string | null;
}

/**
 * Strict Content Security Policy of /panel (PAN-S3): only scripts carrying
 * this request's nonce run, plus what they load ('strict-dynamic'), which
 * covers Firebase sign-in and its reCAPTCHA.
 */
export function buildPanelCsp({ nonce, isDev, apiOrigin }: PanelCspOptions): string {
  const connect = ["'self'", apiOrigin, 'https://*.googleapis.com', isDev ? 'ws:' : null];
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ''}`,
    // Radix positions popovers with inline styles; styles cannot run code.
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self'",
    `connect-src ${connect.filter(Boolean).join(' ')}`,
    'frame-src https://*.firebaseapp.com https://www.google.com https://recaptcha.google.com',
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ['upgrade-insecure-requests']),
  ].join('; ');
}

export function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}
