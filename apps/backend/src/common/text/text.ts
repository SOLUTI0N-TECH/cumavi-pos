/**
 * Normalización de textos para comparar nombres sin importar mayúsculas,
 * tildes ni espacios repetidos (mismo criterio que `TextNormalizer` de la app).
 */
export function normalizeName(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Recorta y colapsa espacios, conservando mayúsculas y tildes. */
export function cleanText(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

/** "Illimani Store Ñandú" → "illimani-store-nandu" (máx. 40 caracteres). */
export function slugify(value: string): string {
  const slug = normalizeName(value)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
  return slug.length >= 3 ? slug : `${slug || 'tienda'}-shop`.slice(0, 40);
}

export const SLUG_PATTERN = /^[a-z0-9](-?[a-z0-9]){2,39}$/;

const BOLIVIAN_MOBILE = /^[67]\d{7}$/;

/**
 * Celular boliviano (8 dígitos que empiezan en 6 o 7, con o sin 591) → E.164
 * `+591XXXXXXXX`. Devuelve `null` si no es válido.
 */
export function toBolivianE164(input: string): string | null {
  let digits = input.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('591')) {
    digits = digits.slice(3);
  }
  return BOLIVIAN_MOBILE.test(digits) ? `+591${digits}` : null;
}

/** "+59176543210" → "76543210" (para mostrar o para wa.me sin prefijo). */
export function nationalNumber(e164: string): string {
  return e164.startsWith('+591') ? e164.slice(4) : e164;
}

/** Correo para comparar y guardar: sin espacios y en minúsculas. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}
