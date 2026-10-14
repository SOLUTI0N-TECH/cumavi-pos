import { unprocessable } from '../errors/app-error';

/**
 * Cursor opaco `fecha|id` (base64url) para listas "más nuevos primero".
 * La fecha va en milisegundos (JS); al comparar en SQL usar
 * `date_trunc('milliseconds', columna)` porque Postgres guarda microsegundos.
 */
export function encodeCursor(at: Date, id: string): string {
  return Buffer.from(`${at.toISOString()}|${id}`).toString('base64url');
}

export function decodeCursor(
  cursor?: string,
): { at: string; id: string } | null {
  if (!cursor) return null;
  const [at, id] = Buffer.from(cursor, 'base64url').toString('utf8').split('|');
  if (!at || !id || Number.isNaN(Date.parse(at))) {
    throw unprocessable('validationFailed', 'Invalid cursor');
  }
  return { at, id };
}

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}
