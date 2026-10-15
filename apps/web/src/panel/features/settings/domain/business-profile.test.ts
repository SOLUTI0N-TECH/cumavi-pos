import { describe, expect, it } from 'vitest';

import {
  type BusinessProfile,
  logoProblem,
  profilePatch,
  profileSchema,
  profileToForm,
  settingsSchema,
  slugify,
} from './business-profile';

const profile: BusinessProfile = {
  id: 'business-illimani',
  slug: 'illimani-store',
  name: 'Illimani Store',
  type: 'clothing_and_footwear',
  department: 'la_paz',
  city: 'La Paz',
  taxId: null,
  logoUrl: null,
  status: 'active',
};

describe('profileSchema (NEG-R1, NEG-R2)', () => {
  it('accepts the current profile', () => {
    expect(profileSchema.safeParse(profileToForm(profile)).success).toBe(true);
  });

  it('rejects short names, bad NITs and reserved or malformed slugs', () => {
    const messages = (form: object) =>
      profileSchema.safeParse({ ...profileToForm(profile), ...form }).error?.issues.map((issue) => issue.message);
    expect(messages({ name: 'Il' })).toEqual(['businessNameTooShort']);
    expect(messages({ taxId: '12a' })).toEqual(['invalidTaxId']);
    expect(messages({ slug: 'panel' })).toEqual(['slugReserved']);
    expect(messages({ slug: 'Mi--Tienda' })).toEqual(['invalidSlug']);
  });
});

describe('profilePatch', () => {
  it('sends only what changed, with an empty NIT as null', () => {
    const form = { ...profileToForm({ ...profile, taxId: '1020304' }), name: 'Illimani', taxId: '' };
    expect(profilePatch({ ...profile, taxId: '1020304' }, form)).toEqual({ name: 'Illimani', taxId: null });
    expect(profilePatch(profile, profileToForm(profile))).toEqual({});
  });
});

describe('slugify', () => {
  it('builds a slug from the name', () => {
    expect(slugify('Doña Rosa & Hijos')).toBe('dona-rosa-hijos');
    expect(slugify('  Ferretería  El Tornillo!! ')).toBe('ferreteria-el-tornillo');
  });
});

describe('settingsSchema', () => {
  it('needs whole numbers in range', () => {
    const base = { costUpdateMode: 'last', returnWindowDays: 30, lowStockThreshold: 5, allowSaleWithoutSession: false };
    expect(settingsSchema.safeParse(base).success).toBe(true);
    expect(settingsSchema.safeParse({ ...base, returnWindowDays: 400 }).error?.issues[0]?.message).toBe(
      'returnWindowInvalid',
    );
    expect(settingsSchema.safeParse({ ...base, lowStockThreshold: 2.5 }).error?.issues[0]?.message).toBe(
      'wholeNumber',
    );
  });
});

describe('logoProblem', () => {
  it('accepts JPG, PNG or WebP up to 5 MB', () => {
    expect(logoProblem({ type: 'image/png', size: 1000 })).toBeNull();
    expect(logoProblem({ type: 'image/gif', size: 1000 })).toBe('unsupportedFileType');
    expect(logoProblem({ type: 'image/jpeg', size: 6 * 1024 * 1024 })).toBe('fileTooLarge');
  });
});
