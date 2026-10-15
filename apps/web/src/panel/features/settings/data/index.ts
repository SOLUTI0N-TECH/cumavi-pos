import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { SettingsRepository } from '../domain/business-profile';
import { HttpSettingsRepository } from './http-settings-repository';
import { MockSettingsRepository } from './mock-settings-repository';

/** Demo data or the API, per NEXT_PUBLIC_DATA_SOURCE / NEXT_PUBLIC_MOCK_MODULES. */
export function settingsRepository(api: ApiClient, businessId: string): SettingsRepository {
  return usesMockData('business') ? new MockSettingsRepository(businessId) : new HttpSettingsRepository(api);
}
