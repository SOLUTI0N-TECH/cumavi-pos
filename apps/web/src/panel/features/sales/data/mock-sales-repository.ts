import { ApiError } from '@cumavi-pos/api-client';

import { MockBranchesRepository } from '@/panel/features/branches/data/mock-branches-repository';
import { MockSettingsRepository } from '@/panel/features/settings/data/mock-settings-repository';
import { mockDelay } from '@/panel/shared/mock-delay';
import { boliviaDate } from '@/panel/shared/mock-time';
import {
  cancelBlocker,
  normalizeSaleNumber,
  type ReturnQuery,
  type Sale,
  type SaleListItem,
  type SaleQuery,
  type SaleReceipt,
  type SaleReturn,
  type SalesPage,
  type SalesRepository,
  type SalesSummary,
  summaryOf,
  totalsOf,
} from '../domain/sale';
import { mockSalesState } from './demo-sales';

// Demo sales of the active branch with the history filters and the void
// rules of ventas.md (VEN-R8). In the demo data a void does not move stock.

const error = (status: number, code: string) => new ApiError({ status, code, message: code });

function listItem(sale: Sale): SaleListItem {
  const methods = new Map(
    sale.payments.map((payment) => [payment.paymentMethodId, { name: payment.name, type: payment.type }]),
  );
  return {
    id: sale.id,
    number: sale.number,
    soldAt: sale.soldAt,
    cashRegisterName: sale.cashRegisterName,
    cashierName: sale.cashierName,
    customerName: sale.customerName,
    status: sale.status,
    total: sale.total,
    refunded: sale.refunded,
    units: sale.lines.reduce((sum, line) => sum + line.quantity, 0),
    methods: [...methods.values()],
  };
}

const page = <T>(items: T[], cursor: string | undefined, limit: number) => {
  const start = Number(cursor ?? 0) || 0;
  const next = start + limit;
  return { slice: items.slice(start, next), nextCursor: next < items.length ? String(next) : null };
};

export class MockSalesRepository implements SalesRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    /** With `sale.view_own` only, the server returns the member's own sales. */
    private readonly onlyCashier: string | null,
    private readonly userName: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(query: SaleQuery): Promise<SalesPage> {
    await this.delay();
    const number = query.number ? normalizeSaleNumber(query.number) : null;
    const matching = this.ofBranch()
      .filter((sale) => !query.from || boliviaDate(sale.soldAt) >= query.from)
      .filter((sale) => !query.to || boliviaDate(sale.soldAt) <= query.to)
      .filter((sale) => !query.status || sale.status === query.status)
      .filter((sale) => !query.cashRegisterId || sale.cashRegisterId === query.cashRegisterId)
      .filter(
        (sale) =>
          !query.paymentMethodId || sale.payments.some((payment) => payment.paymentMethodId === query.paymentMethodId),
      )
      .filter((sale) => !query.number || sale.number === number)
      .sort((a, b) => b.soldAt.localeCompare(a.soldAt));
    const { slice, nextCursor } = page(matching, query.cursor, query.limit);
    return { items: slice.map(listItem), nextCursor, totals: totalsOf(matching) };
  }

  async get(id: string): Promise<Sale> {
    await this.delay();
    return structuredClone(this.find(id));
  }

  async cancel(id: string, reason: string): Promise<Sale> {
    await this.delay();
    const sale = this.find(id);
    if (!reason.trim()) throw error(422, 'reasonRequired');
    const blocker = cancelBlocker(sale);
    if (blocker) throw error(409, blocker);
    sale.status = 'cancelled';
    sale.cancelledAt = new Date().toISOString();
    sale.cancelledBy = this.userName;
    sale.cancelReason = reason.trim();
    return structuredClone(sale);
  }

  async summary(range: { from: string; to: string; previousFrom: string; previousTo: string }): Promise<SalesSummary> {
    await this.delay();
    const between = (from: string, to: string) =>
      this.ofBranch().filter((sale) => boliviaDate(sale.soldAt) >= from && boliviaDate(sale.soldAt) <= to);
    return {
      current: summaryOf(between(range.from, range.to)),
      previous: summaryOf(between(range.previousFrom, range.previousTo)),
    };
  }

  async receipt(id: string): Promise<SaleReceipt> {
    await this.delay();
    const sale = this.find(id);
    const instant = async () => {};
    const profile = await new MockSettingsRepository(this.businessId, instant).getProfile();
    const branch = await new MockBranchesRepository(this.businessId, instant).get(sale.branchId);
    return {
      business: { name: profile.name, taxId: profile.taxId, logoUrl: profile.logoUrl },
      branch: {
        name: branch.name,
        address: [branch.address, branch.zone].filter(Boolean).join(', ') || null,
        city: branch.city,
        phone: branch.phone,
        whatsapp: branch.whatsapp,
      },
      sale: structuredClone(sale),
    };
  }

  async listReturns(query: ReturnQuery): Promise<{ items: SaleReturn[]; nextCursor: string | null }> {
    await this.delay();
    const matching = this.ofBranch()
      .flatMap((sale) => sale.returns)
      .filter((item) => !query.from || boliviaDate(item.createdAt) >= query.from)
      .filter((item) => !query.to || boliviaDate(item.createdAt) <= query.to)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const { slice, nextCursor } = page(matching, query.cursor, query.limit);
    return { items: slice.map((item) => structuredClone(item)), nextCursor };
  }

  private ofBranch(): Sale[] {
    return mockSalesState(this.businessId).filter(
      (sale) => sale.branchId === this.branchId && (!this.onlyCashier || sale.cashierName === this.onlyCashier),
    );
  }

  private find(id: string): Sale {
    const sale = this.ofBranch().find((candidate) => candidate.id === id);
    if (!sale) throw error(404, 'saleNotFound');
    return sale;
  }
}
