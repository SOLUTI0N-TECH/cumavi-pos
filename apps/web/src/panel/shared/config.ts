import { panelApiUrl } from './csp';

/**
 * Modules of the panel that can be switched from mock data to the API one by
 * one, as each backend phase lands (docs/paneles/README.md §5).
 */
export type PanelModule =
  | 'session'
  | 'business'
  | 'branches'
  | 'roles'
  | 'catalog'
  | 'inventory'
  | 'cash'
  | 'customers'
  | 'orders'
  | 'team'
  | 'purchases'
  | 'reports'
  | 'subscription';

export type DataSource = 'mock' | 'api';

/** Firebase web app; null until the Cumavi Firebase project is configured. */
export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

const dataSource: DataSource = process.env.NEXT_PUBLIC_DATA_SOURCE === 'api' ? 'api' : 'mock';
const mockModules = new Set(
  (process.env.NEXT_PUBLIC_MOCK_MODULES ?? '')
    .split(',')
    .map((module) => module.trim())
    .filter(Boolean),
);

export const panelConfig = {
  dataSource,
  /** Backend base URL with `/v1`, called from the browser. */
  apiUrl: panelApiUrl(),
  /** Phone sign-in without SMS. Never enabled in production. */
  devAuth: process.env.NEXT_PUBLIC_DEV_AUTH === 'true',
  firebase: firebaseConfig(),
} as const;

/** Whether a module reads demo data instead of the API. */
export function usesMockData(module: PanelModule): boolean {
  return dataSource === 'mock' || mockModules.has(module);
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
