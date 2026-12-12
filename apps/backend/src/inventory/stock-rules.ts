/**
 * Reglas puras del stock mínimo (inventario.md INV-R10). Sin base de datos:
 * `StockService` y la lista de reposición las usan.
 */

/**
 * La variante cruzó su mínimo hacia abajo con este movimiento: antes estaba
 * por encima y ahora quedó en el mínimo o por debajo. Un movimiento que la
 * deja igual de baja (o la sube) no vuelve a avisar.
 */
export function crossedMinimum(
  before: number,
  after: number,
  min: number | null | undefined,
): boolean {
  if (min === null || min === undefined) return false;
  return after < before && after <= min && before > min;
}

/** El mínimo que rige: el de la variante o, si no tiene, el del negocio. */
export function effectiveMin(
  min: number | null | undefined,
  threshold: number,
): number {
  return min ?? threshold;
}

/**
 * Cuánto pedir: hasta el doble del mínimo, descontando lo que ya viene en
 * órdenes confirmadas; al menos 1 (si está en la lista, falta algo).
 */
export function suggestedQuantity(
  quantity: number,
  min: number,
  incoming: number,
): number {
  return Math.max(1, 2 * min - quantity - incoming);
}
