import type { BusinessStatus, BusinessType, Department, Page } from '@cumavi-pos/api-client';

import type { AssistedRegistrationInput, BusinessNote, OwnerInvitation } from './registration';

// Shapes of /v1/admin/businesses. Proposed in docs/paneles/panel-plataforma.md
// §7 (BP2) from plataforma.md §2; replace with the generated types once the
// backend publishes them.

export interface AdminBusinessOwner {
  /** Null while the owner of an assisted registration has not accepted (ADM-R5). */
  id: string | null;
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
  /** Online store orders of the last 30 days (BP2). */
  orders30d: { count: number; amount: number };
  /** Last sale in any branch (BP2). */
  lastSaleAt: string | null;
  /** The online store is enabled (BP2). */
  onlineStore: boolean;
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
  /** Assisted registration whose owner has not accepted yet. */
  ownerInvitation: OwnerInvitation | null;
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

/** BP2: who sold in the last 30 days, who did not, and who signed up in them. */
export type BusinessActivity = 'selling' | 'idle' | 'new';

export const BUSINESS_ACTIVITIES: readonly BusinessActivity[] = ['selling', 'idle', 'new'];

export type BusinessSort = 'recent' | 'sales' | 'name';

export const BUSINESS_SORTS: readonly BusinessSort[] = ['recent', 'sales', 'name'];

export interface BusinessQuery {
  q?: string;
  status?: BusinessStatus;
  type?: BusinessType;
  department?: Department;
  activity?: BusinessActivity;
  sort?: BusinessSort;
  page: number;
  limit: number;
}

const DAY = 24 * 60 * 60 * 1000;

/** BP2 filter as the demo applies it (`now` in ms). */
export function matchesActivity(business: AdminBusiness, activity: BusinessActivity, now: number): boolean {
  if (activity === 'selling') return business.metrics.sales30d.count > 0;
  if (activity === 'idle') return business.metrics.sales30d.count === 0;
  return now - new Date(business.createdAt).getTime() <= 30 * DAY;
}

export function compareBusinesses(sort: BusinessSort): (a: AdminBusiness, b: AdminBusiness) => number {
  if (sort === 'sales') return (a, b) => b.metrics.sales30d.amount - a.metrics.sales30d.amount;
  if (sort === 'name') return (a, b) => a.name.localeCompare(b.name, 'es');
  return (a, b) => b.createdAt.localeCompare(a.createdAt);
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
  /** BP6: assisted registration with an owner invitation. */
  create(input: AssistedRegistrationInput): Promise<AdminBusinessDetail>;
  /** A new seven-day owner invitation for the same phone. */
  renewOwnerInvitation(id: string): Promise<AdminBusinessDetail>;
  /** BP7: internal notes, newest first. */
  listNotes(id: string): Promise<BusinessNote[]>;
  addNote(id: string, text: string): Promise<BusinessNote>;
  /**
   * Temporary password for an owner who forgot theirs (`POST
   * /v1/admin/users/:id/reset-password`): shown once, it must be changed on
   * sign-in and every session of the owner is closed.
   */
  resetOwnerPassword(userId: string): Promise<string>;
}

/**
 * What the businesses screens can show. The demo has everything; the backend
 * does not have yet the metrics and filters of BP2, the branch list, nor the
 * internal notes of BP7.
 */
export interface BusinessesFeatures {
  metrics: boolean;
  filters: boolean;
  branches: boolean;
  notes: boolean;
}

/** ADM-R2: suspending or deactivating needs a reason that goes to the audit log. */
export const MIN_REASON_LENGTH = 10;

export function isValidReason(reason: string): boolean {
  return reason.trim().length >= MIN_REASON_LENGTH;
}
