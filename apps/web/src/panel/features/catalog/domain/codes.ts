// SKU and barcode rules (PRO-R7, PRO-R8), the same as the app's
// ProductCodeRules and SuggestSku, so a code typed in the panel is found by
// the POS scanner and the other way around.

/** Letters without accents, digits, `-`, `_` and `.`; 2–32 characters. */
export const SKU_PATTERN = /^[A-Z0-9._-]{2,32}$/;

/** EAN/UPC digits or Code 128/39 text; 4–32 characters. */
export const BARCODE_PATTERN = /^[A-Z0-9./-]{4,32}$/;

/** Lowercase, without accents and with single spaces: "Artículos  de Baño" → "articulos de bano". */
export function normalizeText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Codes are stored trimmed, uppercase and without spaces: `abc 123` → `ABC123`. */
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '');
}

/** A blank code is valid: codes are optional. */
export function isValidSku(code: string): boolean {
  const normalized = normalizeCode(code);
  return normalized === '' || SKU_PATTERN.test(normalized);
}

export function isValidBarcode(code: string): boolean {
  const normalized = normalizeCode(code);
  return normalized === '' || BARCODE_PATTERN.test(normalized);
}

const FALLBACK_PREFIX = 'PRD';

/** `Calzado` → `CAL`, `Artículos de baño` → `ART`, too short → `PRD`. */
export function skuPrefix(categoryName: string): string {
  const letters = normalizeText(categoryName)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return letters.length < 3 ? FALLBACK_PREFIX : letters.slice(0, 3);
}

/** Next free number for a prefix among the existing SKUs: `CAL-004` after `CAL-003`. */
export function nextSku(prefix: string, existingSkus: readonly (string | null | undefined)[]): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)`);
  let highest = 0;
  for (const sku of existingSkus) {
    const number = Number(pattern.exec(sku ?? '')?.[1] ?? '');
    if (Number.isFinite(number) && number > highest) highest = number;
  }
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

/** SKU of a variant from its product's: `CAL-004` + Rojo, 38 → `CAL-004-ROJ-38`. */
export function variantSku(productSku: string, optionValues: Record<string, string>): string {
  const suffix = Object.values(optionValues)
    .map((value) =>
      normalizeText(value)
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, ''),
    )
    .filter(Boolean)
    .map((value) => value.slice(0, 3))
    .join('-');
  return suffix ? `${productSku}-${suffix}` : productSku;
}
