import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  BusinessProfile,
  BusinessProfilePatch,
  BusinessSettings,
  SettingsRepository,
  UploadedFile,
} from '../domain/business-profile';

/** `/v1/business`, `/v1/business/settings` and `/v1/files` (B0–B1, done). */
export class HttpSettingsRepository implements SettingsRepository {
  /** `api` already sends the business (`withContext`). */
  constructor(private readonly api: ApiClient) {}

  getProfile(): Promise<BusinessProfile> {
    return this.api.get<BusinessProfile>('/business');
  }

  updateProfile(patch: BusinessProfilePatch): Promise<BusinessProfile> {
    return this.api.patch<BusinessProfile>('/business', patch);
  }

  uploadLogo(file: File): Promise<UploadedFile> {
    const body = new FormData();
    body.append('file', file);
    return this.api.post<UploadedFile>('/files', body, { query: { purpose: 'logo' } });
  }

  getSettings(): Promise<BusinessSettings> {
    return this.api.get<BusinessSettings>('/business/settings');
  }

  updateSettings(patch: Partial<BusinessSettings>): Promise<BusinessSettings> {
    return this.api.patch<BusinessSettings>('/business/settings', patch);
  }
}
