/**
 * Client of the Cumavi backend (`cumavi-shop-backend`). The catalog uses it
 * when `NEXT_PUBLIC_API_URL` is set; without it the web runs on the mock
 * data (static export).
 */
export function apiUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, '') || undefined;
}

export function isApiEnabled(): boolean {
  return Boolean(apiUrl());
}

/** Error answered by the API: `{ok: false, code, message, details}`. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(code);
    this.name = 'ApiError';
  }
}

interface Envelope<T> {
  ok: boolean;
  data?: T;
  code?: string;
  details?: Record<string, unknown>;
}

/**
 * `fetch` against `/v1` that unwraps the `{ok, data}` envelope. Server
 * components pass `next.revalidate` for incremental regeneration.
 */
export async function apiFetch<T>(
  path: string,
  init: RequestInit & { next?: { revalidate?: number | false } } = {},
  fetcher: typeof fetch = fetch,
): Promise<T> {
  const base = apiUrl();
  if (!base) throw new Error('NEXT_PUBLIC_API_URL is not set');
  const response = await fetcher(`${base}/v1${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...init.headers,
    },
  });
  const body = (await response.json().catch(() => ({ ok: false }))) as Envelope<T>;
  if (!response.ok || !body.ok) {
    throw new ApiError(response.status, body.code ?? 'unexpected', body.details);
  }
  return body.data as T;
}
