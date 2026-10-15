import { ApiError, BUSINESS_STATUSES, type Page } from '@cumavi-pos/api-client';

import { matchesSearch, mockDelay } from '@/shared/search';
import type {
  AdminBusiness,
  AdminBusinessDetail,
  BusinessesRepository,
  BusinessQuery,
  BusinessTotals,
} from '../domain/admin-business';
import { demoBusinesses } from './demo-businesses';

/** Demo businesses in memory: searches, filters, pages and suspends like the API. */
export class MockBusinessesRepository implements BusinessesRepository {
  private readonly businesses: AdminBusinessDetail[];

  constructor(
    seed: AdminBusinessDetail[] = demoBusinesses(),
    private readonly delay: () => Promise<void> = mockDelay,
  ) {
    this.businesses = seed;
  }

  async list({ q = '', status, page, limit }: BusinessQuery): Promise<Page<AdminBusiness>> {
    await this.delay();
    const matching = this.businesses
      .filter((business) => !status || business.status === status)
      .filter((business) =>
        matchesSearch(q, [
          business.name,
          business.slug,
          business.taxId,
          business.city,
          business.owner.displayName,
          business.owner.phone?.replace(/\D/g, ''),
        ]),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const start = (page - 1) * limit;
    return {
      items: matching.slice(start, start + limit).map(toListItem),
      total: matching.length,
      page,
      limit,
    };
  }

  async get(id: string): Promise<AdminBusinessDetail> {
    await this.delay();
    return structuredClone(this.find(id));
  }

  async suspend(id: string, reason: string): Promise<void> {
    await this.delay();
    const business = this.find(id);
    business.status = 'suspended';
    business.suspendedAt = new Date().toISOString();
    business.suspendedReason = reason.trim();
  }

  async reactivate(id: string): Promise<void> {
    await this.delay();
    const business = this.find(id);
    business.status = 'active';
    business.suspendedAt = null;
    business.suspendedReason = null;
  }

  async totals(): Promise<BusinessTotals> {
    await this.delay();
    const totals = { all: this.businesses.length } as BusinessTotals;
    for (const status of BUSINESS_STATUSES) {
      totals[status] = this.businesses.filter((business) => business.status === status).length;
    }
    return totals;
  }

  private find(id: string): AdminBusinessDetail {
    const business = this.businesses.find((candidate) => candidate.id === id);
    if (!business) throw new ApiError({ status: 404, code: 'businessNotFound', message: 'Business not found' });
    return business;
  }
}

/** List rows carry no branches nor suspension details, like the API's list. */
function toListItem(business: AdminBusinessDetail): AdminBusiness {
  return structuredClone({
    id: business.id,
    slug: business.slug,
    name: business.name,
    type: business.type,
    department: business.department,
    city: business.city,
    status: business.status,
    taxId: business.taxId,
    owner: business.owner,
    createdAt: business.createdAt,
    metrics: business.metrics,
  });
}
