import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HttpCatalogRepository } from '@/features/catalog/data/http-catalog-repository';
import { OrderRejectedError } from '../domain/order-repository';
import { HttpOrderRepository } from './http-order-repository';

/** Responses recorded from `cumavi-shop-backend` (demo seed). */
const STORE = {
  id: 'b1',
  slug: 'illimani-store',
  name: 'Illimani Store',
  tagline: 'Ropa y calzado',
  logoUrl: null,
  bannerUrl: null,
  department: 'la_paz',
  city: 'La Paz',
  whatsapp: '59176543210',
  timeZone: 'America/La_Paz',
  currency: 'BOB',
  acceptOutsideHours: true,
  deliveryNote: null,
  fulfillment: ['pickup', 'delivery'],
  deliveryBranchId: 'c1',
  branches: [
    {
      id: 'c1',
      name: 'Sopocachi',
      zone: 'Sopocachi',
      city: 'La Paz',
      address: 'Av. 20 de Octubre #2145',
      location: { lat: -16.5, lng: -68.1 },
      pickupEnabled: true,
      isDeliveryBranch: true,
      openingHours: [{ day: 1, opens: '09:00', closes: '20:00' }],
      isOpen: true,
    },
    {
      id: 'c2',
      name: 'Miraflores',
      zone: 'Miraflores',
      city: 'La Paz',
      address: 'Av. Busch #1550',
      location: null,
      pickupEnabled: true,
      isDeliveryBranch: false,
      openingHours: [],
      isOpen: false,
    },
  ],
  paymentMethods: [
    { id: 'pm-cash', name: 'Efectivo', type: 'cash', details: null, qrUrl: null },
    { id: 'pm-qr', name: 'QR', type: 'qr', details: null, qrUrl: 'http://api/uploads/qr.png' },
  ],
  categories: [{ id: 'cat-1', name: 'Calzado' }],
};

const PRODUCT = {
  id: 'p1',
  slug: 'zapatillas-urbanas',
  name: 'Zapatillas urbanas',
  categoryId: 'cat-1',
  price: 450,
  description: 'Cómodas',
  images: [{ id: 'img-1', src: 'http://api/uploads/a.webp', thumbSrc: null }],
  options: [{ name: 'Talla', values: ['38', '40'] }],
  variants: [
    { id: 'v38', optionValues: { Talla: '38' }, price: 450, stock: 3, imageId: null },
    { id: 'v40', optionValues: { Talla: '40' }, price: 480, stock: 0, imageId: 'img-1' },
  ],
  stock: 3,
  createdAt: '2026-10-14T12:00:00.000Z',
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

const ok = (data: unknown, status = 200) => json(status, { ok: true, statusCode: status, data });

describe('HTTP repositories', () => {
  beforeEach(() => vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test/'));
  afterEach(() => vi.unstubAllEnvs());

  it('maps the public store and its products', async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      const path = String(url);
      if (path.endsWith('/v1/public/stores/illimani-store')) return ok(STORE);
      if (path.includes('/products?')) {
        return ok({ items: [PRODUCT], total: 1, page: 1, limit: 100 });
      }
      return json(404, { ok: false, code: 'storeDisabled' });
    });
    const repository = new HttpCatalogRepository(fetcher as typeof fetch);

    const store = (await repository.getStore('illimani-store'))!;
    expect(store).toMatchObject({
      department: 'La Paz',
      zone: 'Sopocachi',
      address: 'Av. 20 de Octubre #2145',
      paymentMethods: ['cash', 'qr'],
      fulfillment: ['pickup', 'delivery'],
    });
    expect(store.paymentOptions[1]).toMatchObject({ id: 'pm-qr', name: 'QR' });
    expect(store.branches.map((b) => b.id)).toEqual(['c1', 'c2']);
    expect(String(fetcher.mock.calls[0][0])).toBe(
      'http://api.test/v1/public/stores/illimani-store',
    );

    const [product] = await repository.listProducts(store);
    expect(product.variants[0].price).toBeUndefined();
    expect(product.variants[1]).toMatchObject({ price: 480, imageId: 'img-1' });
    expect(JSON.stringify(product)).not.toMatch(/cost/i);

    expect(await repository.getStore('no-existe')).toBeUndefined();
  });

  it('places an order and explains rejections', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValueOnce(
        ok(
          {
            id: 'o1',
            number: 1001,
            displayNumber: '#1001',
            publicToken: 'tok',
            status: 'new',
            total: 450,
          },
          201,
        ),
      )
      .mockResolvedValueOnce(
        json(409, { ok: false, code: 'priceChanged', details: { lines: [] } }),
      );
    const repository = new HttpOrderRepository(fetcher as typeof fetch);
    const newOrder = {
      storeSlug: 'illimani-store',
      customer: {
        name: 'María Flores',
        phone: '71234567',
        fulfillment: 'pickup' as const,
        address: '',
        note: '',
        paymentMethod: 'qr' as const,
        paymentMethodId: 'pm-qr',
        branchId: 'c2',
      },
      lines: [
        {
          productId: 'p1',
          productName: 'Zapatillas urbanas',
          variantId: 'v38',
          variantLabel: '38',
          unitPrice: 450,
          quantity: 1,
        },
      ],
    };

    const order = await repository.place(newOrder);
    expect(order).toMatchObject({ number: 1001, publicToken: 'tok', total: 450 });
    const body = JSON.parse(fetcher.mock.calls[0][1].body);
    expect(body).toMatchObject({
      branchId: 'c2',
      fulfillment: 'pickup',
      paymentMethodId: 'pm-qr',
      customer: { name: 'María Flores', phone: '71234567' },
      lines: [{ productId: 'p1', variantId: 'v38', quantity: 1, expectedUnitPrice: 450 }],
    });

    await expect(repository.place(newOrder)).rejects.toEqual(
      new OrderRejectedError('priceChanged'),
    );
  });

  it('reads the order status by token', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      ok({
        id: 'o1',
        number: 1001,
        displayNumber: '#1001',
        status: 'confirmed',
        fulfillment: 'pickup',
        createdAt: '2026-10-14T12:00:00.000Z',
        store: { slug: 'illimani-store', name: 'Illimani Store', whatsapp: '59176543210' },
        branch: { id: 'c1', name: 'Sopocachi', address: 'Av. 20 de Octubre' },
        paymentMethod: { name: 'QR', type: 'qr' },
        lines: [
          {
            productId: 'p1',
            variantId: null,
            productName: 'Gorra',
            variantLabel: null,
            unitPrice: 89,
            quantity: 2,
            lineTotal: 178,
          },
        ],
        subtotal: 178,
        deliveryFee: 0,
        total: 178,
        history: [{ status: 'new', at: '2026-10-14T12:00:00.000Z' }],
      }),
    );
    const repository = new HttpOrderRepository(fetcher as typeof fetch);
    const order = await repository.find({ storeSlug: 'illimani-store', token: 'tok' });

    expect(order).toMatchObject({
      number: 1001,
      status: 'confirmed',
      total: 178,
      publicToken: 'tok',
      customer: { fulfillment: 'pickup', paymentMethod: 'qr' },
      lines: [{ productName: 'Gorra', quantity: 2, variantId: undefined }],
    });
    expect(String(fetcher.mock.calls[0][0])).toBe('http://api.test/v1/public/orders/tok');
  });
});
