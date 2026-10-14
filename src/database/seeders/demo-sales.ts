import { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { CashMovementsService } from '../../cash/cash-movements.service';
import { CashSessionsService } from '../../cash/cash-sessions.service';
import { CashSummaryService } from '../../cash/cash-summary.service';
import { ProductsService } from '../../catalog/products/products.service';
import { centsToNumber, toCents } from '../../common/money/money';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { CashRegistersService } from '../../business/cash-registers.service';
import { PaymentMethodsService } from '../../payments/payment-methods.service';
import { SaleCorrectionsService } from '../../sales/sale-corrections.service';
import { SalesService } from '../../sales/sales.service';

interface Line {
  productId: string;
  variantId?: string;
  quantity: number;
}

const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000).toISOString();

/**
 * Caja y ventas de demo en Sopocachi (C1): una sesión del encargado ya
 * cerrada (con pago dividido, una salida y un faltante de Bs 5) y una sesión
 * abierta de la cajera con ventas, una anulada y una devolución parcial.
 */
export async function seedDemoSales(
  app: INestApplicationContext,
  ownerCtx: TenantContext,
  people: { branchId: string; managerId: string; cashierId: string },
): Promise<{ sales: number }> {
  const products = app.get(ProductsService);
  const methods = app.get(PaymentMethodsService);
  const registers = app.get(CashRegistersService);
  const sessions = app.get(CashSessionsService);
  const movements = app.get(CashMovementsService);
  const summaries = app.get(CashSummaryService);
  const sales = app.get(SalesService);
  const corrections = app.get(SaleCorrectionsService);
  const db = app.get(DataSource);

  const atBranch = (userId: string): TenantContext => ({
    ...ownerCtx,
    userId,
    branchId: people.branchId,
  });
  const manager = atBranch(people.managerId);
  const cashier = atBranch(people.cashierId);

  // Productos con stock: simples y la primera variante con unidades.
  const { items } = await products.list(manager, { page: 1, limit: 50 });
  const sellable: Line[] = items
    .map((product): Line | null => {
      if (!product.variants.length) {
        return product.stock >= 3
          ? { productId: product.id, quantity: 1 }
          : null;
      }
      const variant = product.variants.find((v) => v.stock >= 3);
      return variant
        ? { productId: product.id, variantId: variant.id, quantity: 1 }
        : null;
    })
    .filter((line): line is Line => line !== null);
  if (sellable.length < 4) return { sales: 0 };
  const pick = (i: number, quantity = 1): Line => ({
    ...sellable[i % sellable.length],
    quantity,
  });

  const all = await methods.list(manager, false);
  const cash = all.find((m) => m.type === 'cash')!;
  const qr = all.find((m) => m.type === 'qr')!;
  const [register] = await registers.list(manager, people.branchId);

  let count = 0;
  const sell = async (
    ctx: TenantContext,
    sessionId: string,
    lines: Line[],
    hours: number,
    pay: 'cash' | 'qr' | 'split',
    discount = 0,
  ) => {
    const { total } = await sales.quote(ctx, { lines, discount });
    const cents = toCents(total);
    const half = Math.round(cents / 200) * 100;
    const payments =
      pay === 'split'
        ? [
            { paymentMethodId: cash.id, amount: centsToNumber(half) },
            { paymentMethodId: qr.id, amount: centsToNumber(cents - half) },
          ]
        : pay === 'cash'
          ? [
              {
                paymentMethodId: cash.id,
                amount: total,
                // Billete redondo: con cambio.
                tendered: Math.ceil(total / 50) * 50,
              },
            ]
          : [{ paymentMethodId: qr.id, amount: total }];
    count += 1;
    return sales.create(ctx, {
      id: randomUUID(),
      cashSessionId: sessionId,
      soldAt: hoursAgo(hours),
      discount: discount || undefined,
      lines,
      payments,
    });
  };

  // Sesión de la mañana del encargado, ya cerrada con faltante.
  const morning = await sessions.open(manager, {
    id: randomUUID(),
    cashRegisterId: register.id,
    openingAmount: 200,
  });
  await sell(manager, morning.id, [pick(0)], 6, 'cash');
  await sell(manager, morning.id, [pick(1), pick(2)], 5.5, 'split');
  await sell(manager, morning.id, [pick(3, 2)], 5, 'qr', 10);
  await sell(manager, morning.id, [pick(4)], 4.5, 'cash');
  await movements.create(manager, morning.id, {
    id: randomUUID(),
    type: 'out',
    amount: 20,
    reason: 'expense',
    description: 'Compra de bolsas',
  });
  const expected = await summaries.expectedCents(
    await sessions.lockOpen(manager, morning.id, 'share'),
  );
  await sessions.close(manager, morning.id, {
    countedAmount: centsToNumber(expected - 500),
    note: 'Faltan Bs 5',
  });
  await db.query(
    `UPDATE cash_sessions SET opened_at = now() - interval '6 hours 30 minutes',
            closed_at = now() - interval '4 hours'
     WHERE id = $1`,
    [morning.id],
  );

  // Sesión abierta de la cajera.
  const afternoon = await sessions.open(cashier, {
    id: randomUUID(),
    cashRegisterId: register.id,
    openingAmount: 200,
  });
  await db.query(
    `UPDATE cash_sessions SET opened_at = now() - interval '3 hours 30 minutes'
     WHERE id = $1`,
    [afternoon.id],
  );
  await sell(cashier, afternoon.id, [pick(5)], 3, 'cash');
  const twice = await sell(cashier, afternoon.id, [pick(6)], 2.5, 'qr');
  const withReturn = await sell(cashier, afternoon.id, [pick(7, 2)], 2, 'cash');
  await sell(cashier, afternoon.id, [pick(8), pick(9)], 1, 'split');
  await sell(cashier, afternoon.id, [pick(10)], 0.5, 'qr');

  // La anulación y la devolución las hace el encargado (la cajera no puede).
  await corrections.cancel(manager, twice.id, 'Se cobró dos veces');
  await corrections.createReturn(manager, withReturn.id, {
    id: randomUUID(),
    cashSessionId: afternoon.id,
    refundPaymentMethodId: cash.id,
    reason: 'Costura fallada',
    lines: [
      { saleLineId: withReturn.lines[0].id, quantity: 1, restock: false },
    ],
  });
  return { sales: count };
}
