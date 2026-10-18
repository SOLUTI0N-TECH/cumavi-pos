import { ApiError } from '@cumavi-pos/api-client';

import { random } from '@/panel/features/cash/data/demo-sessions';
import { DEMO_CUSTOMERS } from '@/panel/features/customers/data/demo-customers';
import { mockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { catalogPicks, FIRST_ORDER_NUMBER, mockSalesState, type Pick } from '@/panel/features/sales/data/demo-sales';
import type { Sale } from '@/panel/features/sales/domain/sale';
import { boliviaDate } from '@/panel/shared/dates';
import { mockDelay } from '@/panel/shared/mock-delay';
import {
  applyEdit,
  canTransition,
  editProblem,
  isEditable,
  OPEN_STATUSES,
  type Order,
  type OrderEdit,
  type OrderLine,
  type OrderQuery,
  type OrdersRepository,
  type OrderStatus,
  type OrderSummary,
} from '../domain/order';

// Demo online orders. Delivered ones are the demo sales charged from an order
// (each points to its sale and back); the board's orders were placed today.
// `simulateIncomingOrder` lets the demo show a new order arriving.

const states = new Map<string, Order[]>();
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DELIVERY_BRANCH = 'branch-c1';
const NAMES = DEMO_CUSTOMERS.filter((customer) => customer.phone);
const ADDRESSES = ['Calle 21 de Calacoto 8150', 'Av. Arce 2631, edificio Illimani, piso 3', 'Av. Busch 1890, Miraflores'];
const NOTES = ['Por favor envolver para regalo', 'Llamar al llegar', null, null, null];

const round = (amount: number) => Math.round(amount * 100) / 100;

function lineOf(pick: Pick, quantity: number, id: string): OrderLine {
  return {
    id,
    productId: pick.productId,
    productName: pick.productName,
    variantId: pick.variantId,
    variantLabel: pick.variantLabel,
    sku: pick.sku,
    imageUrl: pick.imageUrl,
    quantity,
    unitPrice: pick.price,
    total: round(pick.price * quantity),
  };
}

function onlineMethods(businessId: string) {
  return mockPaymentMethods(businessId).filter((method) => method.isActive && method.showOnline);
}

/** A delivered order rebuilt from the sale that charged it (ECO-R9). */
function fromSale(sale: Sale, picks: Pick[], index: number): Order {
  const next = random(index * 131 + 17);
  const customer = DEMO_CUSTOMERS.find((candidate) => candidate.id === sale.customerId);
  const delivery = Boolean(customer?.address) && next() < 0.6;
  const deliveryFee = delivery ? 15 : 0;
  const soldAt = new Date(sale.soldAt).getTime();
  const at = (hoursBefore: number) => new Date(soldAt - hoursBefore * HOUR).toISOString();
  const payment = sale.payments[0]!;
  const lines = sale.lines.map((line, position) =>
    lineOf(
      picks.find((pick) => pick.variantId === line.variantId) ?? {
        productId: line.productId,
        productName: line.productName,
        variantId: line.variantId,
        variantLabel: line.variantLabel,
        sku: line.sku,
        price: line.unitPrice,
        cost: line.unitCost ?? null,
        imageUrl: null,
      },
      line.quantity,
      `${sale.id}-order-line-${position + 1}`,
    ),
  );
  const subtotal = round(lines.reduce((sum, line) => sum + line.total, 0));
  return {
    id: `order-${sale.orderNumber!.slice(1)}`,
    number: Number(sale.orderNumber!.slice(1)),
    branchId: sale.branchId,
    status: 'delivered',
    fulfillment: delivery ? 'delivery' : 'pickup',
    source: 'web',
    customer: {
      name: sale.customerName ?? '',
      phone: sale.customerPhone ?? '',
      address: delivery ? (customer?.address ?? null) : null,
      note: null,
    },
    customerId: sale.customerId,
    paymentMethod: { id: payment.paymentMethodId, name: payment.name, type: payment.type },
    lines,
    subtotal,
    deliveryFee,
    total: round(subtotal + deliveryFee),
    createdAt: at(3),
    updatedAt: sale.soldAt,
    history: [
      { from: null, to: 'new', at: at(3), by: null, note: null },
      { from: 'new', to: 'confirmed', at: at(2.5), by: sale.cashierName, note: null },
      { from: 'confirmed', to: 'ready', at: at(1), by: sale.cashierName, note: null },
      { from: 'ready', to: 'delivered', at: sale.soldAt, by: sale.cashierName, note: null },
    ],
    saleId: sale.id,
    saleNumber: sale.number,
    cancelReason: null,
  };
}

interface Plan {
  status: OrderStatus;
  branchId: string;
  minutesAgo: number;
  delivery: boolean;
}

/** Today's board (and two cancelled orders of the past days). */
const PLANS: Plan[] = [
  { status: 'new', branchId: 'branch-c1', minutesAgo: 4, delivery: true },
  { status: 'new', branchId: 'branch-c1', minutesAgo: 22, delivery: false },
  { status: 'new', branchId: 'branch-c2', minutesAgo: 9, delivery: false },
  { status: 'confirmed', branchId: 'branch-c1', minutesAgo: 45, delivery: true },
  { status: 'confirmed', branchId: 'branch-c2', minutesAgo: 70, delivery: false },
  { status: 'ready', branchId: 'branch-c1', minutesAgo: 95, delivery: false },
  { status: 'cancelled', branchId: 'branch-c1', minutesAgo: 60 * 26, delivery: true },
  { status: 'cancelled', branchId: 'branch-c2', minutesAgo: 60 * 50, delivery: false },
];

function planned(businessId: string, plan: Plan, number: number, picks: Pick[], now: number): Order {
  const next = random(number * 7 + 3);
  const customer = NAMES[Math.floor(next() * NAMES.length)]!;
  const methods = onlineMethods(businessId);
  const method = methods[Math.floor(next() * methods.length)] ?? mockPaymentMethods(businessId)[0]!;
  const lines = Array.from({ length: 1 + Math.floor(next() * 3) }, (_, index) =>
    lineOf(picks[Math.floor(next() * picks.length)]!, next() < 0.75 ? 1 : 2, `order-${number}-line-${index + 1}`),
  ).filter((line, index, all) => all.findIndex((other) => other.variantId === line.variantId) === index);
  const subtotal = round(lines.reduce((sum, line) => sum + line.total, 0));
  const deliveryFee = plan.delivery && plan.status !== 'new' ? 15 : 0;
  const createdAt = new Date(now - plan.minutesAgo * MINUTE).toISOString();
  const step = (minutes: number) => new Date(now - (plan.minutesAgo - minutes) * MINUTE).toISOString();
  const history: Order['history'] = [{ from: null, to: 'new', at: createdAt, by: null, note: null }];
  const staff = plan.branchId === 'branch-c2' ? 'Jorge Choque' : 'Carla Mamani';
  if (plan.status === 'confirmed' || plan.status === 'ready') history.push({ from: 'new', to: 'confirmed', at: step(6), by: staff, note: null });
  if (plan.status === 'ready') history.push({ from: 'confirmed', to: 'ready', at: step(40), by: staff, note: null });
  if (plan.status === 'cancelled') {
    history.push({ from: 'new', to: 'cancelled', at: step(30), by: staff, note: 'El cliente ya no responde' });
  }
  return {
    id: `order-${number}`,
    number,
    branchId: plan.delivery ? DELIVERY_BRANCH : plan.branchId,
    status: plan.status,
    fulfillment: plan.delivery ? 'delivery' : 'pickup',
    source: next() < 0.15 ? 'whatsapp_import' : 'web',
    customer: {
      name: customer.name,
      phone: customer.phone!,
      address: plan.delivery ? ADDRESSES[Math.floor(next() * ADDRESSES.length)]! : null,
      note: NOTES[Math.floor(next() * NOTES.length)] ?? null,
    },
    customerId: customer.id,
    paymentMethod: { id: method.id, name: method.name, type: method.type },
    lines,
    subtotal,
    deliveryFee,
    total: round(subtotal + deliveryFee),
    createdAt,
    updatedAt: history[history.length - 1]!.at,
    history,
    saleId: null,
    saleNumber: null,
    cancelReason: plan.status === 'cancelled' ? 'El cliente ya no responde' : null,
  };
}

function stateOf(businessId: string): Order[] {
  let state = states.get(businessId);
  if (!state) {
    const picks = catalogPicks(businessId);
    const delivered = mockSalesState(businessId)
      .filter((sale) => sale.orderNumber)
      .map((sale, index) => fromSale(sale, picks, index));
    const last = delivered.reduce((highest, order) => Math.max(highest, order.number), FIRST_ORDER_NUMBER - 1);
    const now = Date.now();
    const open = picks.length
      ? [...PLANS]
          .sort((a, b) => b.minutesAgo - a.minutesAgo)
          .map((plan, index) => planned(businessId, plan, last + index + 1, picks, now))
      : [];
    state = [...delivered, ...open];
    states.set(businessId, state);
  }
  return state;
}

export function resetMockOrders(businessId: string): void {
  states.delete(businessId);
}

/** Every demo order of the business (the customer's history reads them across branches). */
export function mockOrdersState(businessId: string): Order[] {
  return stateOf(businessId);
}

/** Demo only: a customer places an order now, to watch the board react. */
export function simulateIncomingOrder(businessId: string, branchId: string): Order {
  const state = stateOf(businessId);
  const number = state.reduce((highest, order) => Math.max(highest, order.number), FIRST_ORDER_NUMBER - 1) + 1;
  const order = planned(
    businessId,
    { status: 'new', branchId, minutesAgo: 0, delivery: branchId === DELIVERY_BRANCH && number % 2 === 0 },
    number,
    catalogPicks(businessId),
    Date.now(),
  );
  state.push(order);
  return order;
}

export function summaryOf(order: Order): OrderSummary {
  const rest: Partial<Order> = { ...order };
  delete rest.lines;
  delete rest.history;
  const { lines } = order;
  return {
    ...(rest as Omit<Order, 'lines' | 'history'>),
    units: lines.reduce((sum, line) => sum + line.quantity, 0),
    firstLines: lines.slice(0, 3).map((line) => `${line.quantity} × ${line.productName}${line.variantLabel ? ` (${line.variantLabel})` : ''}`),
  };
}

const error = (status: number, code: string) => new ApiError({ status, code, message: code });

export class MockOrdersRepository implements OrdersRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly userName: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(query: OrderQuery): Promise<{ items: OrderSummary[]; nextCursor: string | null }> {
    await this.delay();
    const matching = stateOf(this.businessId)
      .filter((order) => order.branchId === this.branchId)
      .filter((order) =>
        !query.status
          ? true
          : query.status === 'open'
            ? (OPEN_STATUSES as readonly OrderStatus[]).includes(order.status)
            : order.status === query.status,
      )
      .filter((order) => !query.customerId || order.customerId === query.customerId)
      .filter((order) => !query.from || boliviaDate(order.createdAt) >= query.from)
      .filter((order) => !query.to || boliviaDate(order.createdAt) <= query.to)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const start = Number(query.cursor ?? 0) || 0;
    const next = start + query.limit;
    return { items: matching.slice(start, next).map(summaryOf), nextCursor: next < matching.length ? String(next) : null };
  }

  async get(id: string): Promise<Order> {
    await this.delay();
    return structuredClone(this.find(id));
  }

  async setStatus(
    id: string,
    to: 'confirmed' | 'ready' | 'cancelled',
    options: { note?: string; deliveryFee?: number } = {},
  ): Promise<Order> {
    await this.delay();
    const order = this.find(id);
    if (!canTransition(order.status, to)) throw error(409, 'invalidOrderTransition');
    if (to === 'cancelled' && !options.note?.trim()) throw error(422, 'reasonRequired');
    const at = new Date().toISOString();
    if (to === 'confirmed' && options.deliveryFee !== undefined && order.fulfillment === 'delivery') {
      if (!(options.deliveryFee >= 0)) throw error(422, 'invalidDeliveryFee');
      order.deliveryFee = options.deliveryFee;
      order.total = round(order.subtotal + order.deliveryFee);
    }
    order.history.push({ from: order.status, to, at, by: this.userName, note: options.note?.trim() || null });
    order.status = to;
    order.updatedAt = at;
    if (to === 'cancelled') order.cancelReason = options.note!.trim();
    return structuredClone(order);
  }

  async update(id: string, edit: OrderEdit): Promise<Order> {
    await this.delay();
    const order = this.find(id);
    if (!isEditable(order.status)) throw error(409, 'invalidOrderTransition');
    const problem = editProblem(edit);
    if (problem) throw error(422, problem);
    const { lines, subtotal, total } = applyEdit(order, edit);
    const at = new Date().toISOString();
    Object.assign(order, { lines, subtotal, total, deliveryFee: edit.deliveryFee, updatedAt: at });
    // ECO-R10: edits stay in the history (same state before and after).
    order.history.push({ from: order.status, to: order.status, at, by: this.userName, note: edit.note?.trim() || null });
    return structuredClone(order);
  }

  private find(id: string): Order {
    const order = stateOf(this.businessId).find((candidate) => candidate.id === id && candidate.branchId === this.branchId);
    if (!order) throw error(404, 'orderNotFound');
    return order;
  }
}
