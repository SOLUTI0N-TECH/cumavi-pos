import { ApiError } from '@cumavi-pos/api-client';

import { mockDelay } from '@/panel/shared/mock-delay';
import {
  type BusinessProfile,
  type BusinessProfilePatch,
  type BusinessSettings,
  RESERVED_SLUGS,
  type SettingsRepository,
  type UploadedFile,
} from '../domain/business-profile';

const DEFAULT_SETTINGS: BusinessSettings = {
  costUpdateMode: 'last',
  returnWindowDays: 30,
  lowStockThreshold: 5,
  allowSaleWithoutSession: false,
};

/** Demo profiles of the businesses in session/data/demo-accounts.ts. */
const PROFILES: Record<string, BusinessProfile> = {
  'business-illimani': {
    id: 'business-illimani',
    slug: 'illimani-store',
    name: 'Illimani Store',
    type: 'clothing_and_footwear',
    department: 'la_paz',
    city: 'La Paz',
    taxId: '1020304050',
    logoUrl: null,
    status: 'active',
  },
  'business-patitas': {
    id: 'business-patitas',
    slug: 'veterinaria-patitas',
    name: 'Veterinaria Patitas',
    type: 'pets',
    department: 'santa_cruz',
    city: 'Santa Cruz de la Sierra',
    taxId: null,
    logoUrl: null,
    status: 'suspended',
  },
};

/** Slugs of other businesses on the platform, to show `slugTaken`. */
const TAKEN_SLUGS = new Set(['ferreteria-el-tornillo', 'tienda-dona-rosa', 'kanta-belleza']);

interface MockState {
  profile: BusinessProfile;
  settings: BusinessSettings;
}

const states = new Map<string, MockState>();
const uploads = new Map<string, string>();

/** Settings of a demo business as they are now (purchases read the cost update mode). */
export function mockBusinessSettings(businessId: string): BusinessSettings {
  return { ...(states.get(businessId)?.settings ?? DEFAULT_SETTINGS) };
}

/** Demo business settings kept in memory for the page's lifetime. */
export class MockSettingsRepository implements SettingsRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async getProfile(): Promise<BusinessProfile> {
    await this.delay();
    return structuredClone(this.state().profile);
  }

  async updateProfile(patch: BusinessProfilePatch): Promise<BusinessProfile> {
    await this.delay();
    const state = this.state();
    if (patch.slug !== undefined && patch.slug !== state.profile.slug) {
      if (RESERVED_SLUGS.has(patch.slug)) throw conflict('slugReserved');
      if (TAKEN_SLUGS.has(patch.slug)) throw conflict('slugTaken');
    }
    const { logoFileId, ...rest } = patch;
    state.profile = { ...state.profile, ...rest };
    if (logoFileId !== undefined) state.profile.logoUrl = logoFileId ? (uploads.get(logoFileId) ?? null) : null;
    return structuredClone(state.profile);
  }

  async uploadLogo(file: File): Promise<UploadedFile> {
    await this.delay();
    const id = `file-${uploads.size + 1}`;
    // The browser's own copy of the image stands in for the server URL.
    const url = URL.createObjectURL(file);
    uploads.set(id, url);
    return { id, url };
  }

  async getSettings(): Promise<BusinessSettings> {
    await this.delay();
    return { ...this.state().settings };
  }

  async updateSettings(patch: Partial<BusinessSettings>): Promise<BusinessSettings> {
    await this.delay();
    const state = this.state();
    state.settings = { ...state.settings, ...patch };
    return { ...state.settings };
  }

  private state(): MockState {
    let state = states.get(this.businessId);
    if (!state) {
      const profile = PROFILES[this.businessId];
      if (!profile) throw new ApiError({ status: 404, code: 'businessNotFound', message: 'Unknown demo business' });
      state = { profile: structuredClone(profile), settings: { ...DEFAULT_SETTINGS } };
      states.set(this.businessId, state);
    }
    return state;
  }
}

function conflict(code: string): ApiError {
  return new ApiError({ status: 409, code, message: code });
}
