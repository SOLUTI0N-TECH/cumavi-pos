import { describe, expect, it, vi } from 'vitest';

import { buildUrl, createApiClient, withContext } from './client';
import { ApiError } from './errors';

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ok = (data: unknown, status = 200) => json(status, { ok: true, statusCode: status, message: 'OK', data });
const fail = (status: number, code: string, details?: unknown) =>
  json(status, { ok: false, statusCode: status, code, message: code, details });

describe('createApiClient', () => {
  it('returns the envelope data and sends session and context headers', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(ok({ id: 'p1' }));
    const api = createApiClient({
      baseUrl: 'https://api.test/v1/',
      getAccessToken: () => 'token-1',
      getContext: () => ({ businessId: 'b1', branchId: 'c1' }),
      fetch,
    });

    await expect(api.get('/products', { query: { q: 'gorra', page: 2 } })).resolves.toEqual({ id: 'p1' });

    const [url, init] = fetch.mock.calls[0]!;
    expect(url).toBe('https://api.test/v1/products?q=gorra&page=2');
    const headers = new Headers(init?.headers);
    expect(headers.get('Authorization')).toBe('Bearer token-1');
    expect(headers.get('x-business-id')).toBe('b1');
    expect(headers.get('x-branch-id')).toBe('c1');
    expect(headers.get('Idempotency-Key')).toBeNull();
  });

  it('sends an Idempotency-Key and a JSON body on POST', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(ok({ id: 's1' }, 201));
    const api = createApiClient({ baseUrl: 'https://api.test/v1', getAccessToken: () => null, fetch });

    await api.post('/sales', { total: 10 }, { idempotencyKey: 'key-1' });

    const init = fetch.mock.calls[0]![1]!;
    const headers = new Headers(init.headers);
    expect(headers.get('Idempotency-Key')).toBe('key-1');
    expect(headers.get('Content-Type')).toBe('application/json');
    expect(init.body).toBe('{"total":10}');
  });

  it('throws ApiError with the backend code and field errors', async () => {
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValue(fail(422, 'validationFailed', { fields: { name: ['too short'] } }));
    const api = createApiClient({ baseUrl: 'https://api.test/v1', getAccessToken: () => null, fetch });

    const error = await api.post('/categories', { name: 'a' }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe('validationFailed');
    expect((error as ApiError).fieldErrors).toEqual({ name: 'too short' });
  });

  it('renews the token once on 401 and retries with the same idempotency key', async () => {
    let token = 'expired';
    const fetch = vi
      .fn<typeof globalThis.fetch>()
      .mockResolvedValueOnce(fail(401, 'unauthenticated'))
      .mockResolvedValueOnce(ok({ id: 's1' }, 201));
    const renew = vi.fn(async () => {
      token = 'fresh';
      return token;
    });
    const api = createApiClient({
      baseUrl: 'https://api.test/v1',
      getAccessToken: () => token,
      renewAccessToken: renew,
      fetch,
    });

    await expect(api.post('/sales', {})).resolves.toEqual({ id: 's1' });
    expect(renew).toHaveBeenCalledTimes(1);
    const first = new Headers(fetch.mock.calls[0]![1]!.headers);
    const second = new Headers(fetch.mock.calls[1]![1]!.headers);
    expect(second.get('Authorization')).toBe('Bearer fresh');
    expect(second.get('Idempotency-Key')).toBe(first.get('Idempotency-Key'));
  });

  it('reports an expired session when the renewal fails', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockResolvedValue(fail(401, 'unauthenticated'));
    const onSessionExpired = vi.fn();
    const api = createApiClient({
      baseUrl: 'https://api.test/v1',
      getAccessToken: () => 'expired',
      renewAccessToken: async () => null,
      onSessionExpired,
      fetch,
    });

    await expect(api.get('/me')).rejects.toMatchObject({ code: 'unauthenticated', status: 401 });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('turns a failed connection into a networkError', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockRejectedValue(new TypeError('Failed to fetch'));
    const api = createApiClient({ baseUrl: 'https://api.test/v1', getAccessToken: () => null, fetch });

    await expect(api.get('/me')).rejects.toMatchObject({ code: 'networkError', status: 0 });
  });
});

describe('buildUrl', () => {
  it('skips empty values and repeats arrays', () => {
    expect(
      buildUrl('https://api.test/v1', 'stock', { variantIds: ['a', 'b'], q: '', cursor: null }),
    ).toBe('https://api.test/v1/stock?variantIds=a&variantIds=b');
  });
});

describe('withContext', () => {
  it('sends the fixed business and branch on every call', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async () => ok([]));
    const api = withContext(
      createApiClient({ baseUrl: 'https://api.test/v1', getAccessToken: () => 't', fetch }),
      { businessId: 'b1', branchId: 'c1' },
    );

    await api.get('/orders');
    await api.get('/orders', { context: { branchId: 'c2' } });

    const first = new Headers(fetch.mock.calls[0]![1]!.headers);
    const second = new Headers(fetch.mock.calls[1]![1]!.headers);
    expect([first.get('x-business-id'), first.get('x-branch-id')]).toEqual(['b1', 'c1']);
    expect([second.get('x-business-id'), second.get('x-branch-id')]).toEqual(['b1', 'c2']);
  });
});
