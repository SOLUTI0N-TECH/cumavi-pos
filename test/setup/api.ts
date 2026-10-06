import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';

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

  /** Crea una cuenta nueva y devuelve la sesión completa. */
  async register(
    email = randomEmail(),
    password = TEST_PASSWORD,
    displayName = 'Usuario Prueba',
  ): Promise<Session> {
    const res = await this.post('/v1/auth/register', {
      displayName,
      email,
      password,
    });
    if (res.status !== 201) {
      throw new Error(`register failed: ${JSON.stringify(res.body)}`);
    }
    return res.body.data as Session;
  }

  login(email: string, password = TEST_PASSWORD) {
    return this.post<Session>('/v1/auth/login', { email, password });
  }
}

export interface Session {
  accessToken: string;
  refreshToken: string;
  user: { id: string; email: string; mustChangePassword: boolean };
  memberships: any[];
}

export const TEST_PASSWORD = 'Prueba123';

export const randomEmail = () => `user-${randomUUID()}@cumavi.test`;

export const registerBody = (overrides: Record<string, unknown> = {}) => ({
  name: 'Ferretería El Clavo',
  type: 'hardware',
  department: 'santa_cruz',
  city: 'Santa Cruz de la Sierra',
  categoryNames: ['Herramientas', 'Pinturas'],
  paymentMethods: ['qr'],
  ...overrides,
});
