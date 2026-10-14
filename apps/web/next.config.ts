import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Without `NEXT_PUBLIC_API_URL` (mock catalog) every page is prebuilt into
 * `out/` and can be hosted anywhere. With the backend the site needs the
 * Next.js runtime: pages are generated on demand and regenerated every
 * minute (ISR), so prices and stock stay fresh and link previews update.
 */
const nextConfig: NextConfig = {
  output: process.env.NEXT_PUBLIC_API_URL ? undefined : 'export',
  trailingSlash: true,
  // No image server in a static site: photos are served as they are.
  images: { unoptimized: true },
  reactStrictMode: true,
};

export default withNextIntl(nextConfig);
