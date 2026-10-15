import { unwrapEnvelope } from './envelope';
import { ApiError } from './errors';
import { uuidv7 } from './ids';

/** Business and branch the call acts on (headers `x-business-id`, `x-branch-id`). */
export interface ApiContext {
  businessId?: string | null;
  branchId?: string | null;
}

export interface ApiClientOptions {
  /** Base URL including the version prefix, e.g. `https://api.cumavi.shop/v1`. */
  baseUrl: string;
  getAccessToken: () => string | null;
  /**
   * Gets a new access token after a 401 (the session layer makes sure only one
   * renewal runs at a time). Resolves to null when the session is gone.
   */
  renewAccessToken?: () => Promise<string | null>;
  getContext?: () => ApiContext;
  /** Called when the session cannot be renewed; the app sends the person to sign in. */
  onSessionExpired?: () => void;
  fetch?: typeof fetch;
}

export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  query?: Record<string, QueryValue | QueryValue[]>;
  body?: unknown;
  /** POSTs send a fresh Idempotency-Key; pass one to reuse it across user retries. */
  idempotencyKey?: string;
  /** Overrides the business or branch for this call only. */
  context?: ApiContext;
  signal?: AbortSignal;
}

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClient {
  request<T>(method: Method, path: string, options?: RequestOptions): Promise<T>;
  get<T>(path: string, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  post<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  put<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: Omit<RequestOptions, 'body'>): Promise<T>;
  delete<T>(path: string, options?: Omit<RequestOptions, 'body'>): Promise<T>;
}

/**
 * HTTP client of the CUMAVI API: reads the `{ ok, data }` envelope, throws
 * ApiError with the backend's code, sends the session and context headers,
 * and renews the access token once when it has expired.
 */
export function createApiClient(options: ApiClientOptions): ApiClient {
  const doFetch = options.fetch ?? ((input, init) => fetch(input, init));
  const baseUrl = options.baseUrl.replace(/\/+$/, '');

  async function send(
    method: Method,
    path: string,
    request: RequestOptions,
    idempotencyKey: string | undefined,
    token: string | null,
  ): Promise<Response> {
    const headers = new Headers({ Accept: 'application/json' });
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const context = { ...options.getContext?.(), ...request.context };
    if (context.businessId) headers.set('x-business-id', context.businessId);
    if (context.branchId) headers.set('x-branch-id', context.branchId);
    if (idempotencyKey) headers.set('Idempotency-Key', idempotencyKey);

    let body: BodyInit | undefined;
    if (request.body instanceof FormData) {
      body = request.body;
    } else if (request.body !== undefined) {
      headers.set('Content-Type', 'application/json');
      body = JSON.stringify(request.body);
    }

    try {
      return await doFetch(buildUrl(baseUrl, path, request.query), {
        method,
        headers,
        body,
        signal: request.signal,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') throw error;
      throw new ApiError({ status: 0, code: 'networkError', message: String(error) });
    }
  }

  async function request<T>(method: Method, path: string, request: RequestOptions = {}): Promise<T> {
    const idempotencyKey = method === 'POST' ? (request.idempotencyKey ?? uuidv7()) : undefined;

    let response = await send(method, path, request, idempotencyKey, options.getAccessToken());
    if (response.status === 401 && options.renewAccessToken) {
      const token = await options.renewAccessToken();
      if (!token) {
        options.onSessionExpired?.();
        throw await toError(response);
      }
      // Same idempotency key: the backend answers a replay with the first result.
      response = await send(method, path, request, idempotencyKey, token);
      if (response.status === 401) options.onSessionExpired?.();
    }

    if (response.status === 204) return undefined as T;
    return unwrapEnvelope<T>(response.status, await readJson(response));
  }

  return {
    request,
    get: (path, opts) => request('GET', path, opts),
    post: (path, body, opts) => request('POST', path, { ...opts, body }),
    put: (path, body, opts) => request('PUT', path, { ...opts, body }),
    patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
    delete: (path, opts) => request('DELETE', path, opts),
  };
}

export function buildUrl(
  baseUrl: string,
  path: string,
  query?: Record<string, QueryValue | QueryValue[]>,
): string {
  const url = `${baseUrl}/${path.replace(/^\/+/, '')}`;
  if (!query) return url;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined && item !== null && item !== '') params.append(key, String(item));
    }
  }
  const search = params.toString();
  return search ? `${url}?${search}` : url;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

async function toError(response: Response): Promise<ApiError> {
  try {
    unwrapEnvelope(response.status, await readJson(response));
  } catch (error) {
    if (error instanceof ApiError) return error;
  }
  return new ApiError({ status: response.status, code: 'unknown', message: response.statusText });
}

/**
 * Same client, acting on a fixed business and branch: what the panel hands to
 * everything inside `/panel/<slug>`, so no request goes out without them.
 */
export function withContext(api: ApiClient, context: ApiContext): ApiClient {
  const request: ApiClient['request'] = (method, path, options = {}) =>
    api.request(method, path, { ...options, context: { ...context, ...options.context } });
  return {
    request,
    get: (path, opts) => request('GET', path, opts),
    post: (path, body, opts) => request('POST', path, { ...opts, body }),
    put: (path, body, opts) => request('PUT', path, { ...opts, body }),
    patch: (path, body, opts) => request('PATCH', path, { ...opts, body }),
    delete: (path, opts) => request('DELETE', path, opts),
  };
}
