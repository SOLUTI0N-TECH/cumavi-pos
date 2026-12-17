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
  /** Inventory counts: the backend has no `/inventory-counts` yet. */
  | 'counts'
  | 'cash'
  | 'customers'
  | 'orders'
  | 'team'
  | 'purchases'
  | 'reports'
  | 'subscription';

export type DataSource = 'mock' | 'api';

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
} as const;

/** Whether a module reads demo data instead of the API. */
export function usesMockData(module: PanelModule): boolean {
  return dataSource === 'mock' || mockModules.has(module);
}

/**
 * Whether the panel would show demo data inside a real business: the panel
 * runs on the API but this module still has no backend. Such modules are
 * hidden or shown as "coming soon" rather than with made-up numbers.
 */
export function awaitsBackend(module: PanelModule): boolean {
  return dataSource === 'api' && mockModules.has(module);
}
