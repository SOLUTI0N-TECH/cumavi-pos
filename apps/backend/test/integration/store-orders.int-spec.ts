import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { io, type Socket } from 'socket.io-client';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures, OwnerWithBusiness } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

describe('Online store and orders (B7)', () => {
  let app: NestFastifyApplication;
  let api: Api;
  let db: DataSource;
  let fixtures: Fixtures;
  let baseUrl: string;

  beforeAll(async () => {
    app = await createTestApp();
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
    api = new Api(app);
    db = app.get(DataSource);
    fixtures = new Fixtures(api, db);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Negocio con la sucursal principal vendiendo en línea y la tienda activa. */
  async function openStore() {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    await api.patch(
      `/v1/branches/${owner.mainBranchId}`,
      { sellsOnline: true, pickupEnabled: true, deliveryEnabled: true },
      pos.as(),
    );
    const enabled = await api.patch(
      '/v1/online-store',
      {
        isEnabled: true,
        tagline: 'Todo para tu casa',
        whatsapp: '76543210',
        deliveryBranchId: owner.mainBranchId,
      },
      pos.as(),
    );
    if (enabled.status !== 200) throw new Error(JSON.stringify(enabled.body));
    const slug = enabled.body.data.slug as string;
    return { owner, pos, slug };
  }

  const placeOrder = (
    slug: string,
    owner: OwnerWithBusiness,
    body: Record<string, unknown>,
  ) =>
    api.post(`/v1/public/stores/${slug}/orders`, {
      id: randomUUID(),
      branchId: owner.mainBranchId,
      fulfillment: 'pickup',
      customer: { name: 'María Flores', phone: '71234567' },
      ...body,
    });

  it('requires a way to deliver and an online payment method', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const noBranch = await api.patch(
      '/v1/online-store',
      { isEnabled: true },
      pos.as(),
    );
    expect(noBranch.body.code).toBe('onlineFulfillmentRequired');

    await api.patch(
      `/v1/branches/${owner.mainBranchId}`,
      { sellsOnline: true, pickupEnabled: true },
      pos.as(),
    );
    const { cash, qr } = await pos.methods();
    for (const method of [cash, qr]) {
      await api.patch(
        `/v1/payment-methods/${method.id}`,
        { showOnline: false },
        pos.as(),
      );
    }
    const noMethod = await api.patch(
      '/v1/online-store',
      { isEnabled: true },
      pos.as(),
    );
    expect(noMethod.body.code).toBe('onlinePaymentMethodRequired');

    // Deshabilitada: la web responde storeDisabled.
    const slug = (await api.get('/v1/online-store', pos.as())).body.data.slug;
    const hidden = await api.get(`/v1/public/stores/${slug}`);
    expect(hidden.status).toBe(404);
    expect(hidden.body.code).toBe('storeDisabled');
  });

  it('serves the public catalog without costs', async () => {
    const { pos, slug, owner } = await openStore();
    const visible = await pos.product(120, 4);
    const hidden = await pos.product(90, 4);
    await api.patch(
      `/v1/products/${hidden.id}`,
      { showOnline: false },
      pos.as(),
    );
    const empty = await pos.product(50, 0);

    const directory = await api.get('/v1/public/stores');
    expect(
      directory.body.data.some((s: { slug: string }) => s.slug === slug),
    ).toBe(true);

    const store = await api.get(`/v1/public/stores/${slug}`);
    expect(store.status).toBe(200);
    expect(store.body.data).toMatchObject({
      slug,
      tagline: 'Todo para tu casa',
      whatsapp: '59176543210',
      fulfillment: ['pickup', 'delivery'],
      deliveryBranchId: owner.mainBranchId,
    });
    expect(store.body.data.paymentMethods.length).toBeGreaterThan(0);

    const products = await api.get(`/v1/public/stores/${slug}/products`);
    const ids = products.body.data.items.map((p: { id: string }) => p.id);
    expect(ids).toContain(visible.id);
    expect(ids).not.toContain(hidden.id);
    expect(ids).not.toContain(empty.id); // agotado y showOutOfStock = false
    expect(JSON.stringify(products.body)).not.toMatch(/cost/i);

    const detailSlug = products.body.data.items[0].slug;
    const detail = await api.get(
      `/v1/public/stores/${slug}/products/${detailSlug}`,
    );
    expect(detail.body.data.price).toBe(120);
    expect(JSON.stringify(detail.body)).not.toMatch(/cost/i);
  });

  it('places an order with server prices and stock, without duplicates', async () => {
    const { pos, slug, owner } = await openStore();
    const shirt = await pos.product(100, 2);

    const short = await placeOrder(slug, owner, {
      lines: [{ productId: shirt.id, quantity: 3 }],
      paymentMethodId: (await pos.methods()).qr.id,
    });
    expect(short.status).toBe(409);
    expect(short.body.code).toBe('insufficientStock');

    const changed = await placeOrder(slug, owner, {
      lines: [{ productId: shirt.id, quantity: 1, expectedUnitPrice: 80 }],
      paymentMethodId: (await pos.methods()).qr.id,
    });
    expect(changed.body.code).toBe('priceChanged');
    expect(changed.body.details.lines[0].current).toBe(100);

    const id = randomUUID();
    const body = {
      id,
      branchId: owner.mainBranchId,
      fulfillment: 'pickup',
      customer: { name: 'María Flores', phone: '71234567', note: 'Talla M' },
      paymentMethodId: (await pos.methods()).qr.id,
      lines: [{ productId: shirt.id, quantity: 2, expectedUnitPrice: 100 }],
    };
    const placed = await api.post(`/v1/public/stores/${slug}/orders`, body);
    expect(placed.status).toBe(201);
    expect(placed.body.data).toMatchObject({
      number: 1001,
      displayNumber: '#1001',
      status: 'new',
      total: 200,
    });
    const again = await api.post(`/v1/public/stores/${slug}/orders`, body);
    expect(again.body.data.number).toBe(1001);

    const status = await api.get(
      `/v1/public/orders/${placed.body.data.publicToken}`,
    );
    expect(status.body.data).toMatchObject({
      number: 1001,
      status: 'new',
      store: { slug, whatsapp: '59176543210' },
      lines: [{ productId: shirt.id, quantity: 2, unitPrice: 100 }],
    });
    expect(JSON.stringify(status.body)).not.toMatch(/cost|publicToken/i);

    // No reserva stock; el cliente se creó por celular.
    expect(
      (await api.get(`/v1/products/${shirt.id}`, pos.as())).body.data.stock,
    ).toBe(2);
    const customers = await api.get('/v1/customers?q=71234567', pos.as());
    expect(customers.body.data.items[0]).toMatchObject({
      name: 'María Flores',
      source: 'onlineOrder',
    });

    const delivery = await placeOrder(slug, owner, {
      fulfillment: 'delivery',
      customer: { name: 'An', phone: '71234567' },
      paymentMethodId: (await pos.methods()).qr.id,
      lines: [{ productId: shirt.id, quantity: 1 }],
    });
    expect(delivery.status).toBe(422);
    expect(Object.keys(delivery.body.details.fields).sort()).toEqual([
      'customer.address',
      'customer.name',
    ]);
  });

  it('moves through the inbox and is charged as a sale', async () => {
    const { pos, slug, owner } = await openStore();
    const { cash, qr } = await pos.methods();
    const shirt = await pos.product(100, 5);
    const placed = await placeOrder(slug, owner, {
      paymentMethodId: qr.id,
      lines: [{ productId: shirt.id, quantity: 3 }],
    });
    const orderId = placed.body.data.id as string;

    const inbox = await api.get('/v1/orders?status=new', pos.as());
    expect(inbox.body.data.items.map((o: { id: string }) => o.id)).toEqual([
      orderId,
    ]);

    const skip = await api.post(
      `/v1/orders/${orderId}/status`,
      { to: 'ready' },
      pos.as(),
    );
    expect(skip.body.code).toBe('invalidOrderTransition');

    const confirmed = await api.post(
      `/v1/orders/${orderId}/status`,
      { to: 'confirmed', deliveryFee: 15 },
      pos.as(),
    );
    expect(confirmed.body.data).toMatchObject({
      status: 'confirmed',
      deliveryFee: 15,
      total: 315,
    });

    const lineId = confirmed.body.data.lines[0].id;
    const edited = await api.patch(
      `/v1/orders/${orderId}`,
      { lines: [{ id: lineId, quantity: 2 }] },
      pos.as(),
    );
    expect(edited.body.data.total).toBe(215);
    expect(edited.body.data.history.at(-1)).toMatchObject({ isEdit: true });

    await api.post(`/v1/orders/${orderId}/status`, { to: 'ready' }, pos.as());
    const notEditable = await api.patch(
      `/v1/orders/${orderId}`,
      { deliveryFee: 0 },
      pos.as(),
    );
    expect(notEditable.body.code).toBe('orderNotEditable');

    const sessionId = await pos.open(0);
    const saleId = randomUUID();
    const checkout = () =>
      api.post(
        `/v1/orders/${orderId}/checkout`,
        {
          saleId,
          cashSessionId: sessionId,
          payments: [{ paymentMethodId: cash.id, amount: 215, tendered: 220 }],
        },
        pos.as(),
      );
    const charged = await checkout();
    expect(charged.status).toBe(200);
    expect(charged.body.data.order).toMatchObject({
      status: 'delivered',
      saleId,
    });
    expect(charged.body.data.sale).toMatchObject({
      id: saleId,
      channel: 'onlineOrder',
      orderId,
      subtotal: 200,
      deliveryFee: 15,
      total: 215,
      change: 5,
    });
    expect(
      (await api.get(`/v1/products/${shirt.id}`, pos.as())).body.data.stock,
    ).toBe(3);
    // Reintento: la misma venta, sin descontar dos veces.
    const retry = await checkout();
    expect(retry.body.data.sale.id).toBe(saleId);
    expect(
      (await api.get(`/v1/products/${shirt.id}`, pos.as())).body.data.stock,
    ).toBe(3);
    // El efectivo esperado incluye el envío cobrado.
    expect((await pos.summary(sessionId)).body.data.expectedAmount).toBe(215);

    const cancelled = await placeOrder(slug, owner, {
      customer: { name: 'Pedro Pérez', phone: '72345678' },
      paymentMethodId: qr.id,
      lines: [{ productId: shirt.id, quantity: 1 }],
    });
    const noReason = await api.post(
      `/v1/orders/${cancelled.body.data.id}/status`,
      { to: 'cancelled' },
      pos.as(),
    );
    expect(noReason.body.code).toBe('reasonRequired');
  });

  it('pushes new orders to the branch in real time and notifies', async () => {
    const { pos, slug, owner } = await openStore();
    const shirt = await pos.product(60, 5);
    const socket: Socket = io(`${baseUrl}/realtime`, {
      auth: { token: owner.token },
      transports: ['websocket'],
    });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.on('connect', () => resolve());
        socket.on('connect_error', reject);
      });
      const ack = await socket.emitWithAck('subscribe', {
        businessId: owner.businessId,
        branchId: owner.mainBranchId,
      });
      expect(ack).toEqual({ ok: true });

      const received = new Promise<{ id: string; displayNumber: string }>(
        (resolve) => socket.once('order.created', resolve),
      );
      const placed = await placeOrder(slug, owner, {
        paymentMethodId: (await pos.methods()).qr.id,
        lines: [{ productId: shirt.id, quantity: 1 }],
      });
      const event = await received;
      expect(event).toMatchObject({
        id: placed.body.data.id,
        displayNumber: '#1001',
      });
    } finally {
      socket.disconnect();
    }

    // La bandeja de notificaciones del dueño (se escribe en segundo plano).
    let notifications = await api.get('/v1/notifications', pos.as());
    for (let i = 0; i < 20 && !notifications.body.data.items.length; i++) {
      await new Promise((r) => setTimeout(r, 100));
      notifications = await api.get('/v1/notifications', pos.as());
    }
    expect(notifications.body.data.unreadCount).toBe(1);
    expect(notifications.body.data.items[0]).toMatchObject({
      type: 'order.created',
      title: 'Nuevo pedido #1001',
    });
    await api.post('/v1/notifications/read-all', {}, pos.as());
    expect(
      (await api.get('/v1/notifications', pos.as())).body.data.unreadCount,
    ).toBe(0);
  });

  it('rejects a socket without a valid token', async () => {
    const socket = io(`${baseUrl}/realtime`, {
      auth: { token: 'nope' },
      transports: ['websocket'],
    });
    const reason = await new Promise<string>((resolve) =>
      socket.on('disconnect', resolve),
    );
    expect(reason).toBe('io server disconnect');
    socket.disconnect();
  });
});
