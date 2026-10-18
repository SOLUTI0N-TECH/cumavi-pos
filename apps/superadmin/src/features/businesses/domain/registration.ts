import type { BusinessType, Department } from '@cumavi-pos/api-client';

// Assisted registration (docs/paneles/panel-plataforma.md §4.3, BP6): the
// Cumavi team registers a business with the same data as the app's steps 3
// and 4 (NEG-R1 to NEG-R4) and invites its owner by phone. The business has
// no owner until that person signs in with the phone and accepts (ADM-R5).

export const REGISTRATION_PAYMENT_METHODS = ['cash', 'qr', 'card', 'bank_transfer'] as const;

export type RegistrationPaymentMethod = (typeof REGISTRATION_PAYMENT_METHODS)[number];

/** NEG-R4: the app's `BusinessType.suggestedCategories`, plus the types only the API has. */
const SUGGESTED_CATEGORIES: Record<BusinessType, readonly string[]> = {
  clothing_and_footwear: ['Ropa', 'Calzado', 'Accesorios', 'Deportivo', 'Niños'],
  neighborhood_store: ['Abarrotes', 'Bebidas', 'Limpieza', 'Snacks'],
  food_and_drinks: ['Platos', 'Bebidas', 'Postres', 'Combos'],
  beauty_and_care: ['Cuidado facial', 'Cabello', 'Maquillaje', 'Perfumes'],
  technology: ['Celulares', 'Accesorios', 'Audio', 'Computación'],
  hardware: ['Herramientas', 'Construcción', 'Electricidad', 'Plomería', 'Pinturas'],
  pets: ['Alimento', 'Accesorios', 'Higiene', 'Farmacia veterinaria'],
  other: ['General'],
};

export function suggestedCategories(type: BusinessType): readonly string[] {
  return SUGGESTED_CATEGORIES[type];
}

/** NEG-R2: words the web uses as its own paths (`/panel`, `/ingresar`…). */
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

/** `Panadería La Espiga` → `panaderia-la-espiga`. */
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

export function slugProblem(slug: string): 'invalidSlug' | 'slugReserved' | null {
  if (!/^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/.test(slug) || slug.includes('--')) return 'invalidSlug';
  return RESERVED_SLUGS.has(slug) ? 'slugReserved' : null;
}

export interface RegistrationDraft {
  name: string;
  type: BusinessType | '';
  department: Department | '';
  city: string;
  taxId: string;
  slug: string;
  /** False until the slug is typed by hand: it follows the name. */
  slugEdited: boolean;
  categories: string[];
  paymentMethods: RegistrationPaymentMethod[];
  ownerPhone: string;
  ownerName: string;
  note: string;
}

export function emptyRegistration(): RegistrationDraft {
  return {
    name: '',
    type: '',
    department: '',
    city: '',
    taxId: '',
    slug: '',
    slugEdited: false,
    categories: [],
    paymentMethods: ['cash', 'qr'],
    ownerPhone: '',
    ownerName: '',
    note: '',
  };
}

/** The type presets three suggested categories, as in the app. */
export function withType(draft: RegistrationDraft, type: BusinessType): RegistrationDraft {
  return { ...draft, type, categories: suggestedCategories(type).slice(0, 3) };
}

export function withName(draft: RegistrationDraft, name: string): RegistrationDraft {
  return { ...draft, name, slug: draft.slugEdited ? draft.slug : slugify(name) };
}

/** Bolivian mobile, 8 digits starting with 6 or 7 (AUT-R2). */
export function normalizeMobile(text: string): string | null {
  const digits = text.replace(/\D/g, '').replace(/^591(?=\d{8}$)/, '');
  return /^[67]\d{7}$/.test(digits) ? `+591${digits}` : null;
}

export type RegistrationErrors = Partial<Record<keyof RegistrationDraft, string>>;

/** Same codes as the backend (NEG-R1 to NEG-R3, AUT-R2). */
export function validateRegistration(draft: RegistrationDraft): RegistrationErrors {
  const errors: RegistrationErrors = {};
  if (draft.name.trim().length < 3) errors.name = 'businessNameTooShort';
  if (!draft.type) errors.type = 'businessTypeRequired';
  if (!draft.department) errors.department = 'departmentRequired';
  if (draft.city.trim().length < 2) errors.city = 'cityRequired';
  if (draft.taxId.trim() && !/^\d{5,15}$/.test(draft.taxId.trim())) errors.taxId = 'invalidTaxId';
  const slug = slugProblem(draft.slug);
  if (slug) errors.slug = slug;
  if (draft.categories.length === 0) errors.categories = 'salesCategoryRequired';
  if (draft.paymentMethods.length === 0) errors.paymentMethods = 'paymentMethodRequired';
  if (!normalizeMobile(draft.ownerPhone)) errors.ownerPhone = 'invalidMobileNumber';
  if (draft.ownerName.trim().split(/\s+/).filter(Boolean).length < 2) errors.ownerName = 'fullNameRequired';
  if (draft.note.length > 1000) errors.note = 'noteTooLong';
  return errors;
}

/** Body of `POST /v1/admin/businesses` (BP6). */
export interface AssistedRegistrationInput {
  name: string;
  type: BusinessType;
  department: Department;
  city: string;
  taxId: string | null;
  slug: string;
  categories: string[];
  paymentMethods: RegistrationPaymentMethod[];
  owner: { phone: string; name: string };
  /** First internal note, if any. */
  note: string | null;
}

/** Call only when `validateRegistration` is empty. */
export function registrationInput(draft: RegistrationDraft): AssistedRegistrationInput {
  return {
    name: draft.name.trim(),
    type: draft.type as BusinessType,
    department: draft.department as Department,
    city: draft.city.trim(),
    taxId: draft.taxId.trim() || null,
    slug: draft.slug,
    categories: [...new Set(draft.categories.map((category) => category.trim()).filter(Boolean))],
    paymentMethods: draft.paymentMethods,
    owner: { phone: normalizeMobile(draft.ownerPhone)!, name: draft.ownerName.trim().replace(/\s+/g, ' ') },
    note: draft.note.trim() || null,
  };
}

/** ADM-R5: pending owner of an assisted registration. */
export interface OwnerInvitation {
  phone: string;
  name: string;
  invitedBy: string;
  createdAt: string;
  /** Seven days, like the team invitations (USR-R3). */
  expiresAt: string;
}

export const OWNER_INVITATION_DAYS = 7;

export function isExpired(invitation: Pick<OwnerInvitation, 'expiresAt'>, now: number): boolean {
  return new Date(invitation.expiresAt).getTime() < now;
}

/** BP7: follow-up of the Cumavi team ("llamar el lunes", "pidió capacitación"). */
export interface BusinessNote {
  id: string;
  text: string;
  authorId: string;
  authorName: string;
  createdAt: string;
}

export const NOTE_MAX = 1000;
