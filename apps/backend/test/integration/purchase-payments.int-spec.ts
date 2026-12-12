import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api, RequestOptions } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

interface OrderLine {
  id: string;
}

interface PayablesBody {
  total: number;
  overdue: number;
  suppliers: Array<{
    supplier: { id: string; name: string };
    balance: number;
    overdue: number;
    orderCount: number;
  }>;
  orders: Array<{
    id: string;
    displayNumber: string;
    balance: number;
    overdue: boolean;
    dueDate: string | null;
  }>;
}

describe('Purchase payments and payables (B9)', () => {
  let app: NestFastifyApplication;
  let api: Api;
  let db: DataSource;
  let fixtures: Fixtures;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
    db = app.get(DataSource);
    fixtures = new Fixtures(api, db);
  });

  afterAll(async () => {
    await app.close();
  });

  async function setup() {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const supplier = await newSupplier(pos, 'Distribuidora Andina');
    const methods = await pos.methods();
    return { owner, pos, supplier, methods };
  }

  async function newSupplier(pos: Pos, name: string) {
    return (await api.post('/v1/suppliers', { name }, pos.as())).body.data as {
      id: string;
    };
  }

  /** OC confirmada de [quantity] × [unitCost], con fecha de pago opcional. */
  async function confirmed(
    pos: Pos,
    supplierId: string,
    { quantity = 10, unitCost = 20, dueDate = null as string | null } = {},
  ) {
    const product = await pos.product(100, 0);
    const id = randomUUID();
    const created = await api.post(
      '/v1/purchase-orders',
      {
        id,
        branchId: pos.as().branchId,
        supplierId,
        dueDate,
        lines: [{ productId: product.id, quantity, unitCost }],
      },
      { ...pos.as(), idempotencyKey: id },
    );
    expect(created.status).toBe(201);
    const res = await api.post(
      `/v1/purchase-orders/${id}/confirm`,
      {},
      pos.as(),
    );
    expect(res.status).toBe(200);
    return res.body.data as { id: string; lines: OrderLine[] };
  }

  const pay = (
    pos: Pos,
    orderId: string,
    body: Record<string, unknown>,
    options: Partial<RequestOptions> & { paymentId?: string } = {},
  ) => {
    const paymentId = options.paymentId ?? randomUUID();
    return api.post(
      `/v1/purchase-orders/${orderId}/payments`,
      { id: paymentId, ...body },
      { ...pos.as(), idempotencyKey: paymentId, ...options },
    );
  };

  it('takes an advance, partial payments and never more than owed (COM-R7)', async () => {
    const { pos, supplier, methods } = await setup();
    const po = await confirmed(pos, supplier.id);

    const advance = await pay(pos, po.id, {
      paymentMethodId: methods.qr.id,
      amount: 50,
      reference: 'QR-778',
    });
    expect(advance.status).toBe(200);
    expect(advance.body.data).toMatchObject({
      paymentStatus: 'partial',
      paidAmount: 50,
      balance: 150,
    });
    expect(advance.body.data.payments).toEqual([
      expect.objectContaining({
        amount: 50,
        reference: 'QR-778',
        fromCash: false,
        method: expect.objectContaining({ id: methods.qr.id, isCash: false }),
      }),
    ]);

    const tooMuch = await pay(pos, po.id, {
      paymentMethodId: methods.qr.id,
      amount: 150.01,
    });
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.code).toBe('paymentExceedsDue');
    expect(tooMuch.body.details).toMatchObject({ balance: 150 });

    // Reintentar el mismo pago no lo duplica.
    const paymentId = randomUUID();
    for (let i = 0; i < 2; i++) {
      const rest = await pay(
        pos,
        po.id,
        { paymentMethodId: methods.qr.id, amount: 150 },
        { paymentId },
      );
      expect(rest.status).toBe(200);
      expect(rest.body.data).toMatchObject({
        paymentStatus: 'paid',
        paidAmount: 200,
        balance: 0,
      });
    }
    const [{ count }]: Array<{ count: string }> = await db.query(
      `SELECT count(*) FROM purchase_payments WHERE purchase_order_id = $1`,
      [po.id],
    );
    expect(Number(count)).toBe(2);

    const audit: Array<{ action: string }> = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY created_at`,
      [po.id],
    );
    expect(audit.filter((a) => a.action === 'purchase.paid')).toHaveLength(2);
  });

  it('validates the order status, method and reference', async () => {
    const { owner, pos, supplier, methods } = await setup();
    const product = await pos.product(100, 0);
    const draftId = randomUUID();
    await api.post(
      '/v1/purchase-orders',
      {
        id: draftId,
        branchId: pos.as().branchId,
        supplierId: supplier.id,
        lines: [{ productId: product.id, quantity: 1, unitCost: 10 }],
      },
      pos.as(),
    );
    const draft = await pay(pos, draftId, {
      paymentMethodId: methods.cash.id,
      amount: 5,
    });
    expect(draft.status).toBe(409);
    expect(draft.body.code).toBe('invalidPurchaseTransition');

    const po = await confirmed(pos, supplier.id);
    await db.query(
      `UPDATE payment_methods SET requires_reference = true WHERE id = $1`,
      [methods.qr.id],
    );
    const noReference = await pay(pos, po.id, {
      paymentMethodId: methods.qr.id,
      amount: 5,
    });
    expect(noReference.status).toBe(422);
    expect(noReference.body.code).toBe('paymentReferenceRequired');

    const unknown = await pay(pos, po.id, {
      paymentMethodId: randomUUID(),
      amount: 5,
    });
    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('paymentMethodNotFound');

    const zero = await pay(pos, po.id, {
      paymentMethodId: methods.cash.id,
      amount: 0,
    });
    expect(zero.status).toBe(422);

    // Sin purchase.pay (encargado) → 403.
    const manager = await fixtures.addMember(
      owner.businessId,
      'branch_manager',
      [owner.mainBranchId],
    );
    const denied = await pay(
      pos,
      po.id,
      { paymentMethodId: methods.cash.id, amount: 5 },
      { token: manager },
    );
    expect(denied.status).toBe(403);
  });

  it('pays from the cash drawer: a supplier payment out of the session (COM-R8)', async () => {
    const { pos, supplier, methods } = await setup();
    const sessionId = await pos.open(200);
    // Bs 400 adeudados: el límite lo pone la caja, no la orden.
    const po = await confirmed(pos, supplier.id, { quantity: 20 });

    const paid = await pay(pos, po.id, {
      paymentMethodId: methods.cash.id,
      amount: 50,
      fromCashSessionId: sessionId,
    });
    expect(paid.status).toBe(200);
    expect(paid.body.data.payments[0]).toMatchObject({
      amount: 50,
      fromCash: true,
    });

    const summary = await pos.summary(sessionId);
    expect(summary.body.data.expectedAmount).toBe(150);
    const movements = await api.get(
      `/v1/cash-sessions/${sessionId}/movements`,
      pos.as(),
    );
    expect(movements.body.data).toEqual([
      expect.objectContaining({
        type: 'out',
        reason: 'supplierPayment',
        amount: 50,
        description: expect.stringContaining('Distribuidora Andina'),
      }),
    ]);
    const [movement]: Array<{ source_type: string; source_id: string }> =
      await db.query(
        `SELECT source_type, source_id FROM cash_movements WHERE session_id = $1`,
        [sessionId],
      );
    expect(movement.source_type).toBe('purchase_payment');
    expect(movement.source_id).toBe(paid.body.data.payments[0].id);

    // Más de lo que hay en caja.
    const short = await pay(pos, po.id, {
      paymentMethodId: methods.cash.id,
      amount: 150.5,
      fromCashSessionId: sessionId,
    });
    expect(short.status).toBe(409);
    expect(short.body.code).toBe('insufficientCash');

    // Un método que no es efectivo no sale de la caja.
    const qr = await pay(pos, po.id, {
      paymentMethodId: methods.qr.id,
      amount: 10,
      fromCashSessionId: sessionId,
    });
    expect(qr.status).toBe(422);

    // Con la caja cerrada.
    await api.post(
      `/v1/cash-sessions/${sessionId}/close`,
      { countedAmount: 150 },
      pos.as(),
    );
    const closed = await pay(pos, po.id, {
      paymentMethodId: methods.cash.id,
      amount: 10,
      fromCashSessionId: sessionId,
    });
    expect(closed.status).toBe(409);
    expect(closed.body.code).toBe('cashSessionNotOpen');
    const [{ paid_amount }]: Array<{ paid_amount: string }> = await db.query(
      `SELECT paid_amount FROM purchase_orders WHERE id = $1`,
      [po.id],
    );
    expect(Number(paid_amount)).toBe(50);
  });

  it('cancels only while payments fit what is owed (COM-R6b)', async () => {
    const { pos, supplier, methods } = await setup();
    const paidOrder = await confirmed(pos, supplier.id);
    await pay(pos, paidOrder.id, {
      paymentMethodId: methods.qr.id,
      amount: 10,
    });
    const cancel = await api.post(
      `/v1/purchase-orders/${paidOrder.id}/cancel`,
      {},
      pos.as(),
    );
    expect(cancel.status).toBe(409);
    expect(cancel.body.code).toBe('paymentExceedsDue');

    // Recibidas 6 de 10 a Bs 20: se deben Bs 120; con Bs 100 pagados cierra.
    const po = await confirmed(pos, supplier.id);
    await api.post(
      `/v1/purchase-orders/${po.id}/receipts`,
      {
        id: randomUUID(),
        lines: [{ orderLineId: po.lines[0].id, quantity: 6 }],
      },
      pos.as(),
    );
    await pay(pos, po.id, { paymentMethodId: methods.qr.id, amount: 100 });
    const closed = await api.post(
      `/v1/purchase-orders/${po.id}/cancel`,
      { reason: 'No llegó el resto' },
      pos.as(),
    );
    expect(closed.status).toBe(200);
    expect(closed.body.data).toMatchObject({
      status: 'received',
      closedWithPending: true,
      amountDue: 120,
      balance: 20,
      paymentStatus: 'partial',
    });
    const over = await pay(pos, po.id, {
      paymentMethodId: methods.qr.id,
      amount: 20.01,
    });
    expect(over.body.code).toBe('paymentExceedsDue');
  });

  it('lists what is owed by due date and by supplier', async () => {
    const { pos, supplier, methods } = await setup();
    const other = await newSupplier(pos, 'Importadora Illimani');
    const late = await confirmed(pos, supplier.id, { dueDate: '2020-01-10' });
    const soon = await confirmed(pos, other.id, {
      quantity: 5,
      dueDate: '2099-01-10',
    });
    const noDate = await confirmed(pos, supplier.id, { unitCost: 10 });
    const settled = await confirmed(pos, other.id, { quantity: 1 });
    await pay(pos, settled.id, { paymentMethodId: methods.qr.id, amount: 20 });
    await pay(pos, late.id, { paymentMethodId: methods.qr.id, amount: 50 });

    const res = await api.get('/v1/payables', pos.as());
    expect(res.status).toBe(200);
    const body = res.body.data as PayablesBody;
    expect(body.orders.map((o) => o.id)).toEqual([late.id, soon.id, noDate.id]);
    expect(body.orders[0]).toMatchObject({ balance: 150, overdue: true });
    expect(body.orders[1].overdue).toBe(false);
    expect(body.total).toBe(150 + 100 + 100);
    expect(body.overdue).toBe(150);
    expect(body.suppliers).toEqual([
      expect.objectContaining({
        supplier: expect.objectContaining({ id: supplier.id }),
        balance: 250,
        overdue: 150,
        orderCount: 2,
      }),
      expect.objectContaining({
        supplier: expect.objectContaining({ id: other.id }),
        balance: 100,
        overdue: 0,
        orderCount: 1,
      }),
    ]);

    const bySupplier = await api.get(
      `/v1/payables?supplierId=${other.id}`,
      pos.as(),
    );
    expect(
      (bySupplier.body.data as PayablesBody).orders.map((o) => o.id),
    ).toEqual([soon.id]);
    const dueSoon = await api.get(
      '/v1/payables?dueBefore=2030-01-01',
      pos.as(),
    );
    expect((dueSoon.body.data as PayablesBody).orders.map((o) => o.id)).toEqual(
      [late.id],
    );
  });
});
