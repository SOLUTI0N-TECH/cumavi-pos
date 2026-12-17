import { z } from 'zod';

import { isValidMobile, normalizePhone } from '@/features/ordering/domain/bolivian-phone';

// `GET/PATCH /v1/online-store` (docs/modulos/ecommerce.md §2): the public
// face of the business at `/<slug>`.

export interface OnlineStoreSettings {
  /** ECO-R1: the store answers only when enabled. */
  enabled: boolean;
  /** Short phrase under the name. */
  tagline: string | null;
  bannerUrl: string | null;
  /** Number customers write to; the business's or a branch's. */
  whatsapp: string | null;
  /** How and when deliveries are made, shown at checkout. */
  deliveryNote: string | null;
  /** ECO-R3: branch that ships deliveries. */
  deliveryBranchId: string | null;
  /** ECO-R6: take orders when every branch is closed. */
  acceptOrdersWhenClosed: boolean;
  showOutOfStock: boolean;
}

/** `bannerFileId`: a file uploaded for the banner, or null to remove it. */
export type OnlineStorePatch = Partial<Omit<OnlineStoreSettings, 'bannerUrl'>> & { bannerFileId?: string | null };

export interface OnlineStoreRepository {
  get(): Promise<OnlineStoreSettings>;
  update(patch: OnlineStorePatch): Promise<OnlineStoreSettings>;
  /** `POST /v1/online-store/banner` (multipart, `file`). */
  uploadBanner(file: File): Promise<OnlineStoreSettings>;
}

export const onlineStoreSchema = z.object({
  tagline: z.string().trim().max(120, { message: 'tooLong' }),
  whatsapp: z
    .string()
    .trim()
    .refine((value) => value === '' || isValidMobile(value), { message: 'invalidMobileNumber' }),
  deliveryNote: z.string().trim().max(300, { message: 'tooLong' }),
});

export type OnlineStoreForm = z.input<typeof onlineStoreSchema>;

export function settingsToForm(settings: OnlineStoreSettings): OnlineStoreForm {
  return {
    tagline: settings.tagline ?? '',
    whatsapp: settings.whatsapp ?? '',
    deliveryNote: settings.deliveryNote ?? '',
  };
}

export function formToPatch(form: z.output<typeof onlineStoreSchema>): OnlineStorePatch {
  return {
    tagline: form.tagline || null,
    whatsapp: form.whatsapp ? normalizePhone(form.whatsapp) : null,
    deliveryNote: form.deliveryNote || null,
  };
}

/** What keeps the store from selling, in the order the panel lists the fixes. */
export type StoreProblem = 'disabled' | 'noOnlineBranch' | 'noDeliveryBranch' | 'noOnlineMethod';

export function storeProblems({
  settings,
  branches,
  onlineMethods,
}: {
  settings: OnlineStoreSettings;
  branches: readonly { id: string; isActive: boolean; sellsOnline: boolean; deliveryEnabled: boolean }[];
  onlineMethods: number;
}): StoreProblem[] {
  const problems: StoreProblem[] = [];
  if (!settings.enabled) problems.push('disabled');
  const online = branches.filter((branch) => branch.isActive && branch.sellsOnline);
  if (online.length === 0) problems.push('noOnlineBranch');
  if (online.some((branch) => branch.deliveryEnabled) && !online.some((branch) => branch.id === settings.deliveryBranchId)) {
    problems.push('noDeliveryBranch');
  }
  if (onlineMethods === 0) problems.push('noOnlineMethod');
  return problems;
}
