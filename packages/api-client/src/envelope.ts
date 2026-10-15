import { ApiError } from './errors';

/** Successful response of the API: `{ ok: true, statusCode, message, data }`. */
export interface ApiSuccess<T> {
  ok: true;
  statusCode: number;
  message: string;
  data: T;
}

/** Failed response of the API (arquitectura-backend.md §5). */
export interface ApiFailure {
  ok: false;
  statusCode: number;
  code: string;
  message: string;
  details?: Record<string, unknown>;
  path?: string;
}

/** Paginated list: `data = { items, total, page, limit }`. */
export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

/** Cursor list for long histories (sales, stock movements). */
export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

/**
 * Returns `data` of a successful envelope, or throws an ApiError with the
 * backend's code. A body that is not an envelope becomes `invalidResponse`.
 */
export function unwrapEnvelope<T>(status: number, body: unknown): T {
  if (isEnvelope(body)) {
    if (body.ok) return (body as ApiSuccess<T>).data;
    const failure = body as ApiFailure;
    throw new ApiError({
      status: failure.statusCode ?? status,
      code: failure.code ?? 'unknown',
      message: failure.message ?? '',
      details: failure.details,
    });
  }
  throw new ApiError({
    status,
    code: status >= 200 && status < 300 ? 'invalidResponse' : 'unknown',
    message: `Unexpected response (HTTP ${status})`,
  });
}

function isEnvelope(body: unknown): body is ApiSuccess<unknown> | ApiFailure {
  return typeof body === 'object' && body !== null && typeof (body as { ok?: unknown }).ok === 'boolean';
}
