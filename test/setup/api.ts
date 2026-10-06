import { NestFastifyApplication } from '@nestjs/platform-fastify';
import type {
  FirebaseTokenVerifier,
  VerifiedFirebaseToken,
} from '../../src/firebase/firebase-token.verifier';
import { unauthorized } from '../../src/common/errors/app-error';

export interface ApiResponse<T = any> {
  status: number;
  body: { ok: boolean; code?: string; data?: T; [key: string]: any };
}

export interface RequestOptions {
  token?: string;
  businessId?: string;
  branchId?: string;
  idempotencyKey?: string;
  body?: unknown;
}

/** Cliente HTTP mínimo sobre `app.inject` con los headers de Cumavi. */
export class Api {
  constructor(private readonly app: NestFastifyApplication) {}

  async request<T = any>(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    options: RequestOptions = {},
  ): Promise<ApiResponse<T>> {
    const headers: Record<string, string> = {};
    if (options.token) headers.authorization = `Bearer ${options.token}`;
    if (options.businessId) headers['x-business-id'] = options.businessId;
    if (options.branchId) headers['x-branch-id'] = options.branchId;
    if (options.idempotencyKey) {
      headers['idempotency-key'] = options.idempotencyKey;
    }
    const res = await this.app.inject({
      method,
      url,
      headers,
      ...(options.body !== undefined && { payload: options.body as object }),
    });
    return {
      status: res.statusCode,
      body: res.body ? res.json() : { ok: res.statusCode < 400 },
    };
  }

  get = <T = any>(url: string, options?: RequestOptions) =>
    this.request<T>('GET', url, options);
  post = <T = any>(url: string, body?: unknown, options?: RequestOptions) =>
    this.request<T>('POST', url, { ...options, body });
  patch = <T = any>(url: string, body?: unknown, options?: RequestOptions) =>
    this.request<T>('PATCH', url, { ...options, body });
  put = <T = any>(url: string, body?: unknown, options?: RequestOptions) =>
    this.request<T>('PUT', url, { ...options, body });

  /** Login de desarrollo; devuelve la sesión completa. */
  async devLogin(phone = randomPhone(), displayName = 'Usuario Prueba') {
    const res = await this.post('/v1/auth/dev', { phone, displayName });
    if (res.status !== 200) {
      throw new Error(`dev login failed: ${JSON.stringify(res.body)}`);
    }
    return res.body.data as {
      accessToken: string;
      refreshToken: string;
      user: { id: string };
      memberships: any[];
    };
  }
}

/** Celular boliviano aleatorio (7XXXXXXX). */
export const randomPhone = () =>
  `7${String(Math.floor(Math.random() * 10_000_000)).padStart(7, '0')}`;

/**
 * Verificador de Firebase falso: el "ID token" es el JSON del token
 * verificado. `invalid` simula un token rechazado.
 */
export class FakeFirebaseVerifier implements FirebaseTokenVerifier {
  async verify(idToken: string): Promise<VerifiedFirebaseToken> {
    if (idToken === 'invalid') {
      throw unauthorized('verificationCodeInvalid');
    }
    return JSON.parse(idToken) as VerifiedFirebaseToken;
  }
}

export const fakeIdToken = (
  token: Partial<VerifiedFirebaseToken> & { uid: string },
) =>
  JSON.stringify({ emailVerified: false, signInProvider: 'phone', ...token });

export const registerBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Ferretería El Clavo',
  type: 'hardware',
  department: 'santa_cruz',
  city: 'Santa Cruz de la Sierra',
  categoryNames: ['Herramientas', 'Pinturas'],
  paymentMethods: ['qr'],
  ...overrides,
});
