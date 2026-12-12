import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

import { originOf, panelApiUrl } from './src/panel/shared/csp';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

const isDev = process.env.NODE_ENV === 'development';
const apiOrigin = originOf(panelApiUrl());

/**
 * CSP of the store pages (everything except /panel, which gets a stricter
 * nonce-based policy in src/proxy.ts). Store pages are static, and nonces need
 * a render per request, so inline scripts are allowed; what matters is that no
 * script from another origin can run next to the panel (PAN-S2, PAN-S3).
 */
const storeCsp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self'",
  `connect-src 'self'${apiOrigin ? ` ${apiOrigin}` : ''}${isDev ? ' ws:' : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

const nextConfig: NextConfig = {
  // Always served by the Next runtime (Netlify), never as a static export: the
  // panel needs route handlers for its session cookie. Without
  // `NEXT_PUBLIC_API_URL` (mock catalog) store pages are prerendered at build
  // time; with the backend they are generated on demand and regenerated every
  // minute (ISR), so prices and stock stay fresh and link previews update.
  // Trailing slashes kept: shared WhatsApp links already use them.
  trailingSlash: true,
  images: { unoptimized: true },
  reactStrictMode: true,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@cumavi-pos/ui', '@cumavi-pos/api-client'],
  async redirects() {
    return [
      // "Administrar mi tienda": from the store's address to its panel.
      { source: '/:store/admin', destination: '/panel/:store/', permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: '/((?!panel/|panel$).*)',
        headers: [
          { key: 'Content-Security-Policy', value: storeCsp },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
