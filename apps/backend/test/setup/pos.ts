import { randomUUID } from 'crypto';
import { Api, RequestOptions } from './api';
import { OwnerWithBusiness } from './fixtures';

export interface MethodRef {
  id: string;
  name: string;
  type: string;
  isCash: boolean;
}

/** Atajos para specs de caja y ventas: productos, métodos, sesión, venta. */
export class Pos {
  constructor(
    private readonly api: Api,
    readonly owner: OwnerWithBusiness,
  ) {}

  as(branchId = this.owner.mainBranchId, token = this.owner.token) {
    return {
      token,
      businessId: this.owner.businessId,
      branchId,
    } satisfies RequestOptions;
  }

  async methods(): Promise<{ cash: MethodRef; qr: MethodRef }> {
    const res = await this.api.get('/v1/payment-methods', this.as());
    const list = res.body.data as MethodRef[];
    return {
      cash: list.find((m) => m.type === 'cash')!,
      qr: list.find((m) => m.type === 'qr')!,
    };
  }

  async product(price = 100, stock = 10) {
    const categories = await this.api.get('/v1/categories', this.as());
    const res = await this.api.post(
      '/v1/products',
      {
        name: `Producto ${randomUUID().slice(0, 6)}`,
        categoryId: categories.body.data[0].id,
        salePrice: price,
        costPrice: Math.round(price * 0.6),
        stock,
      },
      this.as(),
    );
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data as { id: string; stock: number };
  }

  async register(branchId = this.owner.mainBranchId): Promise<string> {
    const res = await this.api.get(
      `/v1/branches/${branchId}/cash-registers`,
      this.as(branchId),
    );
    return res.body.data[0].id as string;
  }

  async open(
    openingAmount = 200,
    branchId = this.owner.mainBranchId,
    token = this.owner.token,
  ): Promise<string> {
    const res = await this.api.post(
      '/v1/cash-sessions',
      {
        id: randomUUID(),
        cashRegisterId: await this.register(branchId),
        openingAmount,
      },
      this.as(branchId, token),
    );
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data.id as string;
  }

  sell(body: Record<string, unknown>, options: Partial<RequestOptions> = {}) {
    return this.api.post(
      '/v1/sales',
      { id: randomUUID(), soldAt: new Date().toISOString(), ...body },
      { ...this.as(), ...options },
    );
  }

  /** Venta de contado en efectivo exacto; devuelve el cuerpo. */
  async cashSale(
    sessionId: string,
    lines: Array<{ productId: string; quantity: number }>,
    total: number,
  ) {
    const { cash } = await this.methods();
    const res = await this.sell({
      cashSessionId: sessionId,
      lines,
      payments: [{ paymentMethodId: cash.id, amount: total }],
    });
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data;
  }

  async summary(sessionId: string, options: Partial<RequestOptions> = {}) {
    return this.api.get(`/v1/cash-sessions/${sessionId}/summary`, {
      ...this.as(),
      ...options,
    });
  }
}
