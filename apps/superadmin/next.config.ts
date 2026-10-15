import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/**
 * Superadmin of the Cumavi team (docs/paneles/panel-plataforma.md). Every page
 * is rendered per request: src/proxy.ts adds the session check and the CSP.
 */
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@cumavi-pos/ui', '@cumavi-pos/api-client'],
};

export default withNextIntl(nextConfig);
