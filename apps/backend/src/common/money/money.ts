/**
 * Dinero en centavos enteros. Postgres guarda `numeric(12,2)` y TypeORM lo
 * devuelve como string: todo cálculo se hace con estos helpers, nunca con
 * floats.
 */

const AMOUNT_PATTERN = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/** "12.5" | 12.5 → 1250. Lanza si el valor tiene más de 2 decimales. */
export function toCents(value: string | number): number {
  const text = typeof value === 'number' ? value.toFixed(2) : value.trim();
  const match = AMOUNT_PATTERN.exec(text);
  if (!match) {
    throw new Error(`Invalid money amount: ${value}`);
  }
  const [, sign, units, decimals = ''] = match;
  const cents = Number(units) * 100 + Number(decimals.padEnd(2, '0'));
  return sign ? -cents : cents;
}

/** 1250 → "12.50" (formato para guardar en numeric). */
export function fromCents(cents: number): string {
  if (!Number.isInteger(cents)) {
    throw new Error(`Cents must be an integer: ${cents}`);
  }
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  return `${sign}${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/** 1250 → 12.5 (para respuestas JSON). */
export function centsToNumber(cents: number): number {
  return Number(fromCents(cents));
}

export function sumCents(values: number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

/**
 * Reparte `totalCents` en proporción a `weights` (por ejemplo, un descuento
 * global entre las líneas de una venta) con el método del mayor residuo: la
 * suma de las partes es siempre exactamente `totalCents`. Los empates se
 * resuelven a favor del índice menor, igual que la app.
 */
export function prorate(totalCents: number, weights: number[]): number[] {
  if (!Number.isInteger(totalCents) || totalCents < 0) {
    throw new Error(`totalCents must be a non-negative integer: ${totalCents}`);
  }
  if (weights.some((weight) => weight < 0)) {
    throw new Error('weights must be non-negative');
  }
  const weightSum = sumCents(weights);
  if (weightSum === 0) {
    return weights.map(() => 0);
  }

  const exact = weights.map((weight) => (totalCents * weight) / weightSum);
  const parts = exact.map((value) => Math.floor(value));
  let remaining = totalCents - sumCents(parts);

  const byRemainder = exact
    .map((value, index) => ({ index, remainder: value - Math.floor(value) }))
    .sort((a, b) => b.remainder - a.remainder || a.index - b.index);

  for (const { index } of byRemainder) {
    if (remaining === 0) break;
    parts[index] += 1;
    remaining -= 1;
  }
  return parts;
}
