import { normalizeName } from '../../common/text/text';

/**
 * Sugerencia de SKU igual que `suggest_sku.dart` de la app: prefijo de 3
 * letras de la categoría (`CAL`, o `PRD` si no alcanza) y el siguiente número
 * con 3 dígitos (`CAL-004`).
 */
export function skuPrefix(categoryName: string): string {
  const letters = normalizeName(categoryName)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
  return letters.length >= 3 ? letters.slice(0, 3) : 'PRD';
}

export function nextSku(prefix: string, existingSkus: string[]): string {
  const pattern = new RegExp(`^${prefix}-(\\d+)`);
  const highest = existingSkus.reduce((max, sku) => {
    const match = pattern.exec(sku);
    return match ? Math.max(max, Number(match[1])) : max;
  }, 0);
  return `${prefix}-${String(highest + 1).padStart(3, '0')}`;
}

/** SKU de variante: `CAL-004-ROJ-38`. */
export function variantSku(productSku: string, values: string[]): string {
  const parts = values.map((value) =>
    normalizeName(value)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3),
  );
  return [productSku, ...parts.filter(Boolean)].join('-');
}
