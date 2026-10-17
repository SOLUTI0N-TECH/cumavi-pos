import { mockDelay } from '@/panel/shared/mock-delay';
import type { OnlineStorePatch, OnlineStoreRepository, OnlineStoreSettings } from '../domain/online-store';

// Demo online store settings per business.

const states = new Map<string, OnlineStoreSettings>();

function stateOf(businessId: string): OnlineStoreSettings {
  let state = states.get(businessId);
  if (!state) {
    state =
      businessId === 'business-illimani'
        ? {
            enabled: true,
            tagline: 'Moda urbana hecha para La Paz',
            bannerUrl: null,
            whatsapp: '76543210',
            deliveryNote: 'Envíos en La Paz de lunes a sábado, de 15:00 a 19:00. El costo depende de la zona.',
            deliveryBranchId: 'branch-c1',
            acceptOrdersWhenClosed: true,
            showOutOfStock: false,
          }
        : {
            enabled: false,
            tagline: null,
            bannerUrl: null,
            whatsapp: null,
            deliveryNote: null,
            deliveryBranchId: null,
            acceptOrdersWhenClosed: false,
            showOutOfStock: false,
          };
    states.set(businessId, state);
  }
  return state;
}

export function resetMockOnlineStore(businessId: string): void {
  states.delete(businessId);
}

export class MockOnlineStoreRepository implements OnlineStoreRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async get(): Promise<OnlineStoreSettings> {
    await this.delay();
    return { ...stateOf(this.businessId) };
  }

  async update(patch: OnlineStorePatch): Promise<OnlineStoreSettings> {
    await this.delay();
    const state = stateOf(this.businessId);
    const { bannerFileId, ...fields } = patch;
    Object.assign(state, fields, bannerFileId === null ? { bannerUrl: null } : {});
    return { ...state };
  }

  async uploadBanner(file: File): Promise<OnlineStoreSettings> {
    await this.delay();
    const state = stateOf(this.businessId);
    // The browser's preview URL stands in for the stored file.
    state.bannerUrl = URL.createObjectURL(file);
    return { ...state };
  }
}
