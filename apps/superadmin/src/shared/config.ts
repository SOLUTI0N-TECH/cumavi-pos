import { apiUrl } from './security';

/** Modules that move from mock data to the API one by one (docs/paneles/README.md §5). */
export type AdminModule = 'session' | 'businesses' | 'users' | 'metrics' | 'team' | 'audit' | 'subscriptions';

export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

export const adminConfig = {
  /** "mock": demo data, no backend. "api": the backend's /v1/admin/*. */
  dataSource: process.env.NEXT_PUBLIC_DATA_SOURCE === 'api' ? ('api' as const) : ('mock' as const),
  apiUrl: apiUrl(),
  /** Web of the stores and the business panel, to open a business's store. */
  webUrl: process.env.NEXT_PUBLIC_WEB_URL ?? 'http://localhost:3000',
  /** Phone sign-in without SMS. Never enabled in production. */
  devAuth: process.env.NEXT_PUBLIC_DEV_AUTH === 'true',
  firebase: firebaseConfig(),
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

function firebaseConfig(): FirebaseWebConfig | null {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY ?? '',
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? '',
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID ?? '',
  };
  return Object.values(config).every(Boolean) ? config : null;
}
