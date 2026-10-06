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

export const BOLIVIA_DEPARTMENTS = [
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
export type BoliviaDepartment = (typeof BOLIVIA_DEPARTMENTS)[number];

export const BUSINESS_STATUSES = ['active', 'suspended', 'closed'] as const;
export type BusinessStatus = (typeof BUSINESS_STATUSES)[number];

export const COST_UPDATE_MODES = ['last', 'average', 'manual'] as const;
export type CostUpdateMode = (typeof COST_UPDATE_MODES)[number];

/** NIT boliviano: 5 a 15 dígitos. */
export const TAX_ID_PATTERN = /^\d{5,15}$/;

export const DEFAULT_BRANCH_NAME = 'Principal';
export const DEFAULT_CASH_REGISTER_NAME = 'Caja 1';
