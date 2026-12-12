import { unprocessable } from '../../common/errors/app-error';
import { cleanText } from '../../common/text/text';
import type { ProductCodeKind } from '../entities/product-code.entity';

/** Reglas puras del catálogo (docs/modulos/productos.md §4). */

export const PRODUCT_NAME_MIN = 3;
export const PRODUCT_NAME_MAX = 120;
export const MAX_OPTIONS = 3;
export const MAX_OPTION_VALUES = 30;
export const MAX_VARIANTS = 250;
export const MAX_PRODUCT_IMAGES = 10;
export const DEFAULT_VARIANT_KEY = 'default';

const SKU_PATTERN = /^[A-Z0-9._-]{2,32}$/;
const BARCODE_PATTERN = /^[A-Z0-9./-]{4,32}$/;

export interface CleanOption {
  name: string;
  values: string[];
}

/** Nombre limpio de 3+ caracteres (PRO-R1). */
export function validProductName(raw: string): string {
  const name = cleanText(raw);
  if (name.length < PRODUCT_NAME_MIN) {
    throw unprocessable('productNameTooShort', 'Product name is too short');
  }
  return name.slice(0, PRODUCT_NAME_MAX);
}

/** Precio > 0 y costo ≥ 0, en centavos (PRO-R2). */
export function assertPrices(priceCents: number, costCents: number): void {
  if (!(priceCents > 0)) {
    throw unprocessable('invalidSalePrice', 'Sale price must be above 0');
  }
  if (costCents < 0) {
    throw unprocessable('negativeCostPrice', 'Cost cannot be negative');
  }
}

/**
 * Opciones con nombre, al menos un valor, nombres y valores únicos sin
 * importar mayúsculas (PRO-R3).
 */
export function validOptions(options: CleanOption[]): CleanOption[] {
  if (options.length > MAX_OPTIONS) {
    throw unprocessable(
      'incompleteVariantOptions',
      `At most ${MAX_OPTIONS} options per product`,
    );
  }
  const names = new Set<string>();
  const clean = options.map((option) => {
    const name = cleanText(option.name);
    const values = option.values.map((value) => cleanText(value));
    const lowerValues = new Set(values.map((value) => value.toLowerCase()));
    if (
      !name ||
      names.has(name.toLowerCase()) ||
      !values.length ||
      values.some((value) => !value) ||
      lowerValues.size !== values.length ||
      values.length > MAX_OPTION_VALUES
    ) {
      throw unprocessable(
        'incompleteVariantOptions',
        'Each option needs a unique name and unique values',
        { option: option.name },
      );
    }
    names.add(name.toLowerCase());
    return { name, values };
  });
  if (combinationCount(clean) > MAX_VARIANTS) {
    throw unprocessable(
      'incompleteVariantOptions',
      `At most ${MAX_VARIANTS} variants per product`,
    );
  }
  return clean;
}

export function combinationCount(options: CleanOption[]): number {
  return options.length
    ? options.reduce((total, option) => total * option.values.length, 1)
    : 0;
}

/** Todas las combinaciones, en el orden de las opciones (como la app). */
export function combinations(options: CleanOption[]): string[][] {
  return options.reduce<string[][]>(
    (acc, option) =>
      acc.flatMap((prefix) => option.values.map((value) => [...prefix, value])),
    [[]],
  );
}

/** Clave de variante: valores en minúsculas unidos con `/` (PRO-R4). */
export function variantKey(values: string[]): string {
  return values.map((value) => value.toLowerCase()).join('/');
}

export function variantLabel(values: string[]): string {
  return values.join(' · ');
}

/**
 * Valores de una variante a partir de `{Color: 'Rojo', Talla: '40'}`, en el
 * orden de las opciones. Opción o valor desconocido → `incompleteVariantOptions`.
 */
export function valuesFor(
  options: CleanOption[],
  optionValues: Record<string, string>,
): string[] {
  const byName = new Map(
    Object.entries(optionValues).map(([name, value]) => [
      cleanText(name).toLowerCase(),
      cleanText(value),
    ]),
  );
  if (byName.size !== options.length) {
    throw unprocessable(
      'incompleteVariantOptions',
      'A variant needs one value per option',
    );
  }
  return options.map((option) => {
    const value = byName.get(option.name.toLowerCase());
    const match = option.values.find(
      (candidate) => candidate.toLowerCase() === value?.toLowerCase(),
    );
    if (!match) {
      throw unprocessable(
        'incompleteVariantOptions',
        'Variant value is not one of the option values',
        { option: option.name, value },
      );
    }
    return match;
  });
}

/** Sin espacios y en mayúsculas; vacío → null (como `ProductCodeRules`). */
export function normalizeCode(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const code = raw.replace(/\s+/g, '').toUpperCase();
  return code || null;
}

export function assertCodeFormat(kind: ProductCodeKind, code: string): void {
  if (kind === 'sku' && !SKU_PATTERN.test(code)) {
    throw unprocessable('invalidSku', 'Invalid SKU', { code });
  }
  if (kind === 'barcode' && !BARCODE_PATTERN.test(code)) {
    throw unprocessable('invalidBarcode', 'Invalid barcode', { code });
  }
}

/** Códigos repetidos dentro del mismo producto → `productCodeRepeated`. */
export function assertNoRepeatedCodes(codes: string[]): void {
  const seen = new Set<string>();
  for (const code of codes) {
    if (seen.has(code)) {
      throw unprocessable('productCodeRepeated', 'Code used twice', { code });
    }
    seen.add(code);
  }
}

/** `%` y `_` literales dentro de un LIKE. */
export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}
