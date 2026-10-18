import { type ApiClient, BUSINESS_STATUSES, type Page } from '@cumavi-pos/api-client';

import type {
  AdminBusiness,
  AdminBusinessDetail,
  BusinessesRepository,
  BusinessQuery,
  BusinessTotals,
} from '../domain/admin-business';
import type { AssistedRegistrationInput, BusinessNote } from '../domain/registration';

/** `/v1/admin/businesses/*` (docs/modulos/plataforma.md §7). */
export class HttpBusinessesRepository implements BusinessesRepository {
  constructor(private readonly api: ApiClient) {}

  list({ q, status, type, department, activity, sort, page, limit }: BusinessQuery): Promise<Page<AdminBusiness>> {
    // `type`, `department`, `activity` and `sort` are proposed in BP2.
    return this.api.get<Page<AdminBusiness>>('/admin/businesses', {
      query: { q, status, type, department, activity, sort, page, limit },
    });
  }

  get(id: string): Promise<AdminBusinessDetail> {
    return this.api.get<AdminBusinessDetail>(`/admin/businesses/${encodeURIComponent(id)}`);
  }

  async suspend(id: string, reason: string): Promise<void> {
    await this.api.post(`/admin/businesses/${encodeURIComponent(id)}/suspend`, { reason });
  }

  async reactivate(id: string): Promise<void> {
    await this.api.post(`/admin/businesses/${encodeURIComponent(id)}/reactivate`, {});
  }

  /** One small page per status: the totals come from `total` (no metrics endpoint until BP3). */
  async totals(): Promise<BusinessTotals> {
    const [all, ...byStatus] = await Promise.all([
      this.list({ page: 1, limit: 1 }),
      ...BUSINESS_STATUSES.map((status) => this.list({ status, page: 1, limit: 1 })),
    ]);
    return {
      all: all.total,
      ...Object.fromEntries(BUSINESS_STATUSES.map((status, index) => [status, byStatus[index]!.total])),
    } as BusinessTotals;
  }

  create(input: AssistedRegistrationInput): Promise<AdminBusinessDetail> {
    // Proposed BP6: the business of NEG-R3 without an owner yet, plus the owner invitation.
    return this.api.post<AdminBusinessDetail>('/admin/businesses', input);
  }

  renewOwnerInvitation(id: string): Promise<AdminBusinessDetail> {
    return this.api.post<AdminBusinessDetail>(`/admin/businesses/${encodeURIComponent(id)}/owner-invitation`);
  }

  listNotes(id: string): Promise<BusinessNote[]> {
    return this.api.get<BusinessNote[]>(`/admin/businesses/${encodeURIComponent(id)}/notes`);
  }

  addNote(id: string, text: string): Promise<BusinessNote> {
    return this.api.post<BusinessNote>(`/admin/businesses/${encodeURIComponent(id)}/notes`, { text });
  }
}
