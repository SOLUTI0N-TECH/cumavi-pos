import { apiUrl } from './security';

/** Modules that move from mock data to the API one by one (docs/paneles/README.md §5). */
export type AdminModule = 'session' | 'businesses' | 'users' | 'metrics' | 'team' | 'audit' | 'subscriptions';

export const adminConfig = {
  /** "mock": demo data, no backend. "api": the backend's /v1/admin/*. */
  dataSource: process.env.NEXT_PUBLIC_DATA_SOURCE === 'api' ? ('api' as const) : ('mock' as const),
  apiUrl: apiUrl(),
  /** Web of the stores and the business panel, to open a business's store. */
  webUrl: process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3001',
};

const mockModules = new Set(
  (process.env.NEXT_PUBLIC_MOCK_MODULES ?? '')
    .split(',')
    .map((module) => module.trim())
    .filter(Boolean),
);

/** Whether a module reads demo data instead of the API. */
export function usesMockData(module: AdminModule): boolean {
  return adminConfig.dataSource === 'mock' || mockModules.has(module);
}

/**
 * On the API, a module listed in NEXT_PUBLIC_MOCK_MODULES because the backend
 * does not have it yet: its pages say "Muy pronto" instead of showing demo
 * data next to real data. With NEXT_PUBLIC_DATA_SOURCE=mock it is the demo.
 */
export function awaitsBackend(module: AdminModule): boolean {
  return adminConfig.dataSource === 'api' && mockModules.has(module);
}
