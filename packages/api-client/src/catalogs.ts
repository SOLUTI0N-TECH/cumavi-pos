// Enumerations of the API (docs/modelo-de-datos.md §2). Each app keeps the
// Spanish labels in its own messages, keyed by these values.

export const BUSINESS_TYPES = [
  'clothing_and_footwear',
  'neighborhood_store',
  'food_and_drinks',
  'beauty_and_care',
  'technology',
  'hardware',
  'pets',
  'other',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

/** The nine departments of Bolivia, as `businesses.department` stores them. */
export const DEPARTMENTS = [
  'beni',
  'chuquisaca',
  'cochabamba',
  'la_paz',
  'oruro',
  'pando',
  'potosi',
  'santa_cruz',
  'tarija',
] as const;

export type Department = (typeof DEPARTMENTS)[number];

export const BUSINESS_STATUSES = ['active', 'suspended', 'closed'] as const;
