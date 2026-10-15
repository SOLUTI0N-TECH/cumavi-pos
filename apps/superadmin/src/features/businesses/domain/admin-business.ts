import type { BusinessStatus, BusinessType, Department, Page } from '@cumavi-pos/api-client';

// Shapes of /v1/admin/businesses. Proposed in docs/paneles/panel-plataforma.md
// §7 (BP2) from plataforma.md §2; replace with the generated types once the
// backend publishes them.

export interface AdminBusinessOwner {
  id: string;
  displayName: string;
  phone: string | null;
  email: string | null;
}

/** Aggregated numbers only: a superadmin never sees a business's sales one by one (PLA-R1). */
export interface AdminBusinessMetrics {
  branches: number;
  members: number;
  products: number;
  sales30d: { count: number; amount: number };
  /** Last sign-in of any member. */
  lastActivityAt: string | null;
}

export interface AdminBusiness {
  id: string;
  slug: string;
  name: string;
  type: BusinessType;
  department: Department;
  city: string;
  status: BusinessStatus;
  taxId: string | null;
  owner: AdminBusinessOwner;
  createdAt: string;
  metrics: AdminBusinessMetrics;
}

export interface AdminBusinessBranch {
  id: string;
  name: string;
  code: string;
  city: string;
  zone: string | null;
  isActive: boolean;
  isDefault: boolean;
}

export interface AdminBusinessDetail extends AdminBusiness {
  branches: AdminBusinessBranch[];
  onlineStoreEnabled: boolean;
  suspendedAt: string | null;
  suspendedReason: string | null;
}

export interface BusinessQuery {
  q?: string;
  status?: BusinessStatus;
  page: number;
  limit: number;
}

export type BusinessTotals = Record<BusinessStatus | 'all', number>;

export interface BusinessesRepository {
  list(query: BusinessQuery): Promise<Page<AdminBusiness>>;
  get(id: string): Promise<AdminBusinessDetail>;
  /** PLA-R2: cuts every member's access and hides the store; deletes nothing. */
  suspend(id: string, reason: string): Promise<void>;
  reactivate(id: string): Promise<void>;
  /** Businesses per status, for Inicio. */
  totals(): Promise<BusinessTotals>;
}

/** ADM-R2: suspending or deactivating needs a reason that goes to the audit log. */
export const MIN_REASON_LENGTH = 10;

export function isValidReason(reason: string): boolean {
  return reason.trim().length >= MIN_REASON_LENGTH;
}
