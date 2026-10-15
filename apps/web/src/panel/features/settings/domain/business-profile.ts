import {
  BUSINESS_TYPES,
  type BusinessStatus,
  type BusinessType,
  type Department,
  DEPARTMENTS,
} from '@cumavi-pos/api-client';
import { z } from 'zod';

// `GET/PATCH /v1/business` and `/v1/business/settings`
// (docs/modulos/auth-y-negocio.md §7, docs/modelo-de-datos.md §2).

export interface BusinessProfile {
  id: string;
  slug: string;
  name: string;
  type: BusinessType;
  department: Department;
  city: string;
  /** NIT, 5–15 digits (NEG-R1). */
  taxId: string | null;
  logoUrl: string | null;
  status: BusinessStatus;
}

export interface BusinessProfilePatch {
  name?: string;
  type?: BusinessType;
  department?: Department;
  city?: string;
  taxId?: string | null;
  slug?: string;
  logoFileId?: string | null;
}

export type CostUpdateMode = 'last' | 'average' | 'manual';
export const COST_UPDATE_MODES: readonly CostUpdateMode[] = ['last', 'average', 'manual'];

export interface BusinessSettings {
  /** How purchases update a variant's cost. */
  costUpdateMode: CostUpdateMode;
  /** Days a sale can still be returned (F5). */
  returnWindowDays: number;
  lowStockThreshold: number;
  allowSaleWithoutSession: boolean;
}

export interface UploadedFile {
  id: string;
  url: string;
}

export interface SettingsRepository {
  getProfile(): Promise<BusinessProfile>;
  updateProfile(patch: BusinessProfilePatch): Promise<BusinessProfile>;
  /** `POST /v1/files?purpose=logo`; then `logoFileId` goes in the profile patch. */
  uploadLogo(file: File): Promise<UploadedFile>;
  getSettings(): Promise<BusinessSettings>;
  updateSettings(patch: Partial<BusinessSettings>): Promise<BusinessSettings>;
}

/**
 * Words the web uses as paths next to the stores (`/panel`, …), so no business
 * may take them as slug (PAN-S7, BN11).
 */
export const RESERVED_SLUGS: ReadonlySet<string> = new Set([
  'panel',
  'admin',
  'api',
  'ingresar',
  'cuenta',
  'ayuda',
  'soporte',
  'tienda',
  'tiendas',
  '_next',
]);

/** NEG-R2: lowercase letters and digits, single hyphens, 3–40 characters. */
export const SLUG_PATTERN = /^[a-z0-9](-?[a-z0-9]){2,39}$/;

/** `Doña Rosa & Hijos` → `dona-rosa-hijos`. */
export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

// Error messages are keys of `panel.validation` (same names as the backend codes).
export const profileSchema = z.object({
  name: z.string().trim().min(3, { message: 'businessNameTooShort' }).max(80, { message: 'tooLong' }),
  type: z.enum(BUSINESS_TYPES, { message: 'required' }),
  department: z.enum(DEPARTMENTS, { message: 'required' }),
  city: z.string().trim().min(2, { message: 'cityRequired' }).max(60, { message: 'tooLong' }),
  taxId: z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d{5,15}$/.test(value), { message: 'invalidTaxId' }),
  slug: z
    .string()
    .trim()
    .regex(SLUG_PATTERN, { message: 'invalidSlug' })
    .refine((value) => !RESERVED_SLUGS.has(value), { message: 'slugReserved' }),
});

export type ProfileForm = z.infer<typeof profileSchema>;

export function profileToForm(profile: BusinessProfile): ProfileForm {
  return {
    name: profile.name,
    type: profile.type,
    department: profile.department,
    city: profile.city,
    taxId: profile.taxId ?? '',
    slug: profile.slug,
  };
}

/** Only the fields that changed, with an empty NIT sent as null. */
export function profilePatch(profile: BusinessProfile, form: ProfileForm): BusinessProfilePatch {
  const patch: BusinessProfilePatch = {};
  if (form.name !== profile.name) patch.name = form.name;
  if (form.type !== profile.type) patch.type = form.type;
  if (form.department !== profile.department) patch.department = form.department;
  if (form.city !== profile.city) patch.city = form.city;
  if ((form.taxId || null) !== profile.taxId) patch.taxId = form.taxId || null;
  if (form.slug !== profile.slug) patch.slug = form.slug;
  return patch;
}

function wholeNumber(min: number, max: number, message: string) {
  return z
    .number({ message: 'wholeNumber' })
    .int({ message: 'wholeNumber' })
    .min(min, { message })
    .max(max, { message });
}

export const settingsSchema = z.object({
  costUpdateMode: z.enum(['last', 'average', 'manual']),
  returnWindowDays: wholeNumber(0, 365, 'returnWindowInvalid'),
  lowStockThreshold: wholeNumber(0, 9999, 'lowStockInvalid'),
  allowSaleWithoutSession: z.boolean(),
});

/** Logo files the backend accepts (archivos-y-notificaciones.md §2). */
export const LOGO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const MAX_LOGO_BYTES = 5 * 1024 * 1024;

export function logoProblem(file: Pick<File, 'type' | 'size'>): 'unsupportedFileType' | 'fileTooLarge' | null {
  if (!(LOGO_TYPES as readonly string[]).includes(file.type)) return 'unsupportedFileType';
  if (file.size > MAX_LOGO_BYTES) return 'fileTooLarge';
  return null;
}
