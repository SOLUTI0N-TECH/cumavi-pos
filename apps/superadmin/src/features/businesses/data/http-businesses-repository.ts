import { ApiError, type ApiClient, BUSINESS_STATUSES, type BusinessStatus, type BusinessType, type Department, type Page } from '@cumavi-pos/api-client';

import type {
  AdminBusiness,
  AdminBusinessDetail,
  BusinessesRepository,
  BusinessQuery,
  BusinessTotals,
} from '../domain/admin-business';
import type { AssistedRegistrationInput, BusinessNote } from '../domain/registration';

/** A row of `GET /v1/admin/businesses`. */
export interface ApiBusinessRow {
  id: string;
  name: string;
  slug: string;
  status: BusinessStatus;
  suspendedReason: string | null;
  owner: { id: string; name: string; phone: string | null };
  branchCount: number;
  memberCount: number;
  createdAt: string;
}

/** `GET /v1/admin/businesses/:id`: the business profile, without owner nor counts. */
export interface ApiBusiness {
  id: string;
  slug: string;
  name: string;
  type: BusinessType;
  department: Department;
  city: string | null;
  taxId: string | null;
  status: BusinessStatus;
  createdAt: string;
}

/** The backend sends the national number (`70000001`); the app shows E.164. */
export function phoneE164(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  return digits.length === 8 ? `+591${digits}` : phone;
}

/**
 * A business from the list row (owner and counts) and the profile (type and
 * place). The metrics of BP2 do not exist yet: zeros that the screens do not
 * show on the API (`businessesFeatures`).
 */
export function businessFromApi(row: ApiBusinessRow | undefined, business: ApiBusiness): AdminBusiness {
  return {
    id: business.id,
    slug: business.slug,
    name: business.name,
    type: business.type,
    department: business.department,
    city: business.city ?? '',
    status: business.status,
    taxId: business.taxId,
    owner: row
      ? { id: row.owner.id, displayName: row.owner.name, phone: phoneE164(row.owner.phone), email: null }
      : { id: null, displayName: '', phone: null, email: null },
    ownerInvitation: null,
    createdAt: business.createdAt,
    metrics: {
      branches: row?.branchCount ?? 0,
      members: row?.memberCount ?? 0,
      products: 0,
      sales30d: { count: 0, amount: 0 },
      orders30d: { count: 0, amount: 0 },
      lastSaleAt: null,
      onlineStore: false,
      lastActivityAt: null,
    },
  };
}

/** `/v1/admin/businesses/*` (B1 + BP2 in progress) and the owner's password reset. */
export class HttpBusinessesRepository implements BusinessesRepository {
  constructor(private readonly api: ApiClient) {}

  /**
   * The backend filters by name or slug and status only (the extra filters
   * are hidden on the API). Its rows have no type nor place: each business of
   * the page is read too.
   */
  async list({ q, status, page, limit }: BusinessQuery): Promise<Page<AdminBusiness>> {
    const rows = await this.rows({ q, status, page, limit });
    const profiles = await Promise.all(rows.items.map((row) => this.profile(row.id)));
    return { ...rows, items: rows.items.map((row, index) => businessFromApi(row, profiles[index]!)) };
  }

  async get(id: string): Promise<AdminBusinessDetail> {
    const business = await this.profile(id);
    // Owner, counts and the suspension reason come only in the list.
    const [rows, onlineStoreEnabled] = await Promise.all([
      this.rows({ q: business.slug, page: 1, limit: 20 }),
      this.storeIsOpen(business.slug),
    ]);
    const row = rows.items.find((candidate) => candidate.id === id);
    return {
      ...businessFromApi(row, business),
      branches: [],
      onlineStoreEnabled,
      suspendedAt: null,
      suspendedReason: business.status === 'suspended' ? (row?.suspendedReason ?? null) : null,
    };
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
      this.rows({ page: 1, limit: 1 }),
      ...BUSINESS_STATUSES.map((status) => this.rows({ status, page: 1, limit: 1 })),
    ]);
    return {
      all: all.total,
      ...Object.fromEntries(BUSINESS_STATUSES.map((status, index) => [status, byStatus[index]!.total])),
    } as BusinessTotals;
  }

  async resetOwnerPassword(userId: string): Promise<string> {
    const { temporaryPassword } = await this.api.post<{ temporaryPassword: string }>(
      `/admin/users/${encodeURIComponent(userId)}/reset-password`,
    );
    return temporaryPassword;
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

  private rows(query: { q?: string; status?: BusinessStatus; page: number; limit: number }): Promise<Page<ApiBusinessRow>> {
    return this.api.get<Page<ApiBusinessRow>>('/admin/businesses', { query: { ...query, q: query.q?.trim() || undefined } });
  }

  private profile(id: string): Promise<ApiBusiness> {
    return this.api.get<ApiBusiness>(`/admin/businesses/${encodeURIComponent(id)}`);
  }

  /** The public store answers only while the business is active and its store is on. */
  private async storeIsOpen(slug: string): Promise<boolean> {
    try {
      await this.api.get(`/public/stores/${encodeURIComponent(slug)}`);
      return true;
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return false;
      throw error;
    }
  }
}
