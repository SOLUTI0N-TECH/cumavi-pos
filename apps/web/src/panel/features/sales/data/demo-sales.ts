import { demoSessionSkeletons, money, random, type SessionSkeleton } from '@/panel/features/cash/data/demo-sessions';
import { DEMO_CUSTOMERS } from '@/panel/features/customers/data/demo-customers';
import { mockCatalogState } from '@/panel/features/catalog/data/mock-catalog-repository';
import { variantLabel } from '@/panel/features/catalog/domain/product';
import { defaultVariantId } from '@/panel/features/inventory/data/mock-inventory-repository';
import { mockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import type { PaymentMethod } from '@/panel/features/payment-methods/domain/payment-method';
import { prorateDiscount, type Sale, type SaleLine, type SalePayment, type SaleReturn } from '../domain/sale';

// Demo sales, generated inside the demo cash sessions with the demo catalog's
// products and the business's payment methods. Caja computes its totals from
// these same sales (CAJ-R4), so both sections tell the same story.

const CUSTOMERS = DEMO_CUSTOMERS.filter((customer) => customer.buys);

const CANCEL_REASONS = ['El cliente se arrepintió', 'Se cobró dos veces', 'Precio mal cobrado'];
const RETURN_REASONS = ['Talla equivocada', 'Producto fallado', 'No era el color que quería'];

/** A product or variant of the demo catalog with its price, to build demo sales and orders. */
export interface Pick {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  sku: string | null;
  price: number;
  /** Cost of the variant (or its product), null when it has none. */
  cost: number | null;
  imageUrl: string | null;
}

export function catalogPicks(businessId: string): Pick[] {
  return mockCatalogState(businessId)
    .products.filter((product) => product.isActive)
    .flatMap((product): Pick[] =>
      product.hasVariants
        ? product.variants
            .filter((variant) => variant.isActive)
            .map((variant) => ({
              productId: product.id,
              productName: product.name,
              variantId: variant.id,
              variantLabel: variantLabel(product.options, variant.optionValues),
              sku: variant.sku,
              price: variant.price ?? product.salePrice,
              cost: variant.costPrice ?? product.costPrice ?? null,
              imageUrl:
                product.images.find((image) => image.id === variant.imageId)?.url ?? product.images[0]?.url ?? null,
            }))
        : [
            {
              productId: product.id,
              productName: product.name,
              variantId: defaultVariantId(product.id),
              variantLabel: '',
              sku: product.sku,
              price: product.salePrice,
              cost: product.costPrice ?? null,
              imageUrl: product.images[0]?.url ?? null,
            },
          ],
    );
}

function choose<T>(next: () => number, items: readonly T[]): T {
  return items[Math.floor(next() * items.length)]!;
}

function paymentOf(method: PaymentMethod, amount: number, id: string, next: () => number): SalePayment {
  const tendered = method.isCash
    ? [amount, Math.ceil(amount / 10) * 10, Math.ceil(amount / 50) * 50, Math.ceil(amount / 100) * 100][Math.floor(next() * 4)]!
    : null;
  return {
    id,
    paymentMethodId: method.id,
    name: method.name,
    type: method.type,
    isCash: method.isCash,
    amount,
    tendered,
    reference: method.requiresReference ? `${method.type === 'qr' ? 'QR' : 'TRF'}-${1000 + Math.floor(next() * 9000)}` : null,
  };
}

function salesOfSession(
  session: SessionSkeleton,
  picks: Pick[],
  methods: PaymentMethod[],
  now: number,
): Omit<Sale, 'number'>[] {
  const next = random(session.seed * 31 + 7);
  const active = methods.filter((method) => method.isActive);
  const cash = active.find((method) => method.isCash) ?? active[0]!;
  const weights: Record<string, number> = { cash: 0.55, qr: 0.3, card: 0.1, bank_transfer: 0.05, other: 0 };
  const pickMethod = () => {
    let roll = next();
    for (const method of active) {
      roll -= weights[method.type] ?? 0;
      if (roll <= 0) return method;
    }
    return cash;
  };
  const start = new Date(session.openedAt).getTime() + 20 * 60 * 1000;
  const end = session.closedAt ? new Date(session.closedAt).getTime() - 20 * 60 * 1000 : Math.min(now, start + 4 * 60 * 60 * 1000);
  const sales: Omit<Sale, 'number'>[] = [];
  // About one sale per Bs 220 of the day's sales, spread over the session.
  const count = end > start ? Math.max(2, Math.round(session.sales / 220)) : 0;
  for (let index = 1; index <= count; index += 1) {
    const id = `sale-${session.id}-${index}`;
    const lines: SaleLine[] = [];
    for (let count = next() < 0.65 ? 1 : next() < 0.8 ? 2 : 3; count > 0; count -= 1) {
      const pick = choose(next, picks);
      if (lines.some((line) => line.variantId === pick.variantId)) continue;
      const quantity = next() < 0.8 ? 1 : 2;
      lines.push({
        id: `${id}-line-${lines.length + 1}`,
        productId: pick.productId,
        productName: pick.productName,
        variantId: pick.variantId,
        variantLabel: pick.variantLabel,
        sku: pick.sku,
        quantity,
        unitPrice: pick.price,
        discountShare: 0,
        total: pick.price * quantity,
        returnedQuantity: 0,
        unitCost: pick.cost,
      });
    }
    const subtotal = lines.reduce((sum, line) => sum + line.total, 0);
    const discount = next() < 0.12 ? Math.min(subtotal, next() < 0.5 ? 10 : money(subtotal * 0.05)) : 0;
    const shares = prorateDiscount(
      lines.map((line) => line.total),
      discount,
    );
    lines.forEach((line, position) => {
      line.discountShare = shares[position]!;
      line.total = Math.round((line.total - shares[position]!) * 100) / 100;
    });
    const total = Math.round((subtotal - discount) * 100) / 100;
    const method = pickMethod();
    const split = method.isCash && total > 200 && next() < 0.15 ? active.find((candidate) => candidate.type === 'qr') : undefined;
    const payments = split
      ? [paymentOf(cash, money(total / 2), `${id}-pay-1`, next), paymentOf(split, Math.round((total - money(total / 2)) * 100) / 100, `${id}-pay-2`, next)]
      : [paymentOf(method, total, `${id}-pay-1`, next)];
    const soldAt = new Date(start + ((end - start) * index) / (count + 1)).toISOString();
    const customer = next() < 0.2 ? choose(next, CUSTOMERS) : null;
    sales.push({
      id,
      branchId: session.branchId,
      cashRegisterId: session.cashRegisterId,
      cashRegisterName: session.cashRegisterName,
      cashSessionId: session.id,
      cashSessionOpen: session.open,
      soldAt,
      cashierName: session.openedBy,
      customerId: customer?.id ?? null,
      customerName: customer?.name ?? null,
      customerPhone: customer?.phone ?? null,
      note: null,
      status: 'completed',
      subtotal,
      discount,
      total,
      refunded: 0,
      lines,
      payments,
      returns: [],
      cancelledAt: null,
      cancelledBy: null,
      cancelReason: null,
      // Most purchases of customers who came through the store are online orders (numbered below).
      orderNumber: customer?.source === 'online_order' && next() < 0.7 ? 'pending' : null,
    });

    // A few sales are voided or returned while the session is open.
    const roll = next();
    const sale = sales[sales.length - 1]!;
    if (roll < 0.04) {
      sale.status = 'cancelled';
      sale.cancelledAt = new Date(new Date(soldAt).getTime() + 8 * 60 * 1000).toISOString();
      sale.cancelledBy = session.openedBy;
      sale.cancelReason = choose(next, CANCEL_REASONS);
    } else if (roll < 0.09 && !session.open) {
      const line = sale.lines[0]!;
      const quantity = line.quantity;
      const amount = line.total;
      // Refunded with the method the customer paid with, like the POS suggests.
      const paidWith = active.find((candidate) => candidate.id === sale.payments[0]!.paymentMethodId) ?? cash;
      sale.returns.push(returnOf(sale, line, quantity, amount, paidWith, session, next));
      line.returnedQuantity = quantity;
      sale.refunded = amount;
      sale.status = sale.lines.length === 1 ? 'returned' : 'partially_returned';
    }
  }
  return sales;
}

function returnOf(
  sale: Omit<Sale, 'number'>,
  line: SaleLine,
  quantity: number,
  amount: number,
  method: PaymentMethod,
  session: SessionSkeleton,
  next: () => number,
): SaleReturn {
  return {
    id: `${sale.id}-return-1`,
    saleId: sale.id,
    saleNumber: '',
    createdAt: new Date(new Date(sale.soldAt).getTime() + 2 * 60 * 60 * 1000).toISOString(),
    userName: session.openedBy,
    reason: choose(next, RETURN_REASONS),
    refundMethodName: method.name,
    refundAmount: amount,
    lines: [
      {
        saleLineId: line.id,
        productName: line.productName,
        variantLabel: line.variantLabel,
        quantity,
        amount,
        restock: true,
      },
    ],
  };
}

const states = new Map<string, Sale[]>();

/** ECO-R7: the first order number of a business. */
export const FIRST_ORDER_NUMBER = 1001;

/** Demo sales of a business, oldest first, numbered per branch (`#0001`). */
export function mockSalesState(businessId: string): Sale[] {
  let sales = states.get(businessId);
  if (!sales) {
    const picks = catalogPicks(businessId);
    const methods = mockPaymentMethods(businessId);
    const now = Date.now();
    const generated = picks.length
      ? demoSessionSkeletons(businessId).flatMap((session) => salesOfSession(session, picks, methods, now))
      : [];
    const counters = new Map<string, number>();
    let orders = FIRST_ORDER_NUMBER - 1;
    sales = generated
      .sort((a, b) => a.soldAt.localeCompare(b.soldAt))
      .map((sale) => {
        const number = (counters.get(sale.branchId) ?? 0) + 1;
        counters.set(sale.branchId, number);
        const label = `#${String(number).padStart(4, '0')}`;
        // ECO-R7: orders are numbered per business from 1001.
        const orderNumber = sale.orderNumber && sale.status !== 'cancelled' ? `#${(orders += 1)}` : null;
        return { ...sale, number: label, orderNumber, returns: sale.returns.map((item) => ({ ...item, saleNumber: label })) };
      });
    states.set(businessId, sales);
  }
  return sales;
}

export function resetMockSales(businessId: string): void {
  states.delete(businessId);
}
