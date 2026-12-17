import { ApiError, BUSINESS_STATUSES, type Page } from '@cumavi-pos/api-client';

import { recordAdminAudit } from '@/features/audit/data/demo-audit';
import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { matchesSearch, mockDelay } from '@/shared/search';
import {
  type AdminBusiness,
  type AdminBusinessDetail,
  type BusinessesRepository,
  type BusinessQuery,
  type BusinessTotals,
  compareBusinesses,
  matchesActivity,
} from '../domain/admin-business';
import {
  type AssistedRegistrationInput,
  type BusinessNote,
  NOTE_MAX,
  OWNER_INVITATION_DAYS,
  slugProblem,
} from '../domain/registration';
import { demoBusinesses } from './demo-businesses';

const DAY = 24 * 60 * 60 * 1000;

/** Demo notes of the team on some businesses, kept for the page's lifetime. */
function demoNotes(): Map<string, BusinessNote[]> {
  const note = (id: string, text: string, authorName: string, authorId: string, createdAt: string): BusinessNote => ({
    id,
    text,
    authorId,
    authorName,
    createdAt,
  });
  return new Map([
    [
      'business-agro-pando',
      [note('note-1', 'Se registró solo y todavía no cargó productos. Llamar el lunes para ofrecer una capacitación.', 'Ana Vargas', 'admin-1', '2026-10-13T14:20:00Z')],
    ],
    [
      'business-illimani',
      [
        note('note-2', 'Pidió una capacitación de compras y reportes para su encargada.', 'Luis Torrez', 'admin-2', '2026-10-12T16:05:00Z'),
        note('note-3', 'Quiere abrir una tercera sucursal en El Alto el próximo mes.', 'Ana Vargas', 'admin-1', '2026-10-15T19:30:00Z'),
      ],
    ],
  ]);
}

let counter = 0;
const failure = (status: number, code: string) => new ApiError({ status, code, message: code });

/** Demo businesses in memory: searches, filters, pages and suspends like the API. */
export class MockBusinessesRepository implements BusinessesRepository {
  private readonly businesses: AdminBusinessDetail[];

  constructor(
    seed: AdminBusinessDetail[] = demoBusinesses(),
    private readonly delay: () => Promise<void> = mockDelay,
    /** Who acts, for the audit log (PLA-R3). */
    private readonly actor: AuditActor | null = null,
    private readonly notes: Map<string, BusinessNote[]> = demoNotes(),
  ) {
    this.businesses = seed;
  }

  async create(input: AssistedRegistrationInput): Promise<AdminBusinessDetail> {
    await this.delay();
    const problem = slugProblem(input.slug);
    if (problem) throw failure(422, problem);
    // NEG-R2: unique on the platform (the business panel's demo stores count too).
    if (this.businesses.some((business) => business.slug === input.slug)) throw failure(409, 'slugTaken');
    const now = new Date();
    const id = `business-new-${(counter += 1)}`;
    const created: AdminBusinessDetail = {
      id,
      slug: input.slug,
      name: input.name,
      type: input.type,
      department: input.department,
      city: input.city,
      status: 'active',
      taxId: input.taxId,
      owner: { id: null, displayName: input.owner.name, phone: input.owner.phone, email: null },
      ownerInvitation: {
        phone: input.owner.phone,
        name: input.owner.name,
        invitedBy: this.actor?.name ?? '',
        createdAt: now.toISOString(),
        expiresAt: new Date(now.getTime() + OWNER_INVITATION_DAYS * DAY).toISOString(),
      },
      createdAt: now.toISOString(),
      metrics: {
        branches: 1,
        members: 0,
        products: 0,
        sales30d: { count: 0, amount: 0 },
        orders30d: { count: 0, amount: 0 },
        lastSaleAt: null,
        onlineStore: false,
        lastActivityAt: null,
      },
      // NEG-R3: the main branch takes the business's city.
      branches: [{ id: `${id}-branch-1`, name: 'Principal', code: 'C1', city: input.city, zone: null, isActive: true, isDefault: true }],
      onlineStoreEnabled: false,
      suspendedAt: null,
      suspendedReason: null,
    };
    this.businesses.push(created);
    recordAdminAudit(this.actor, {
      action: 'business.created',
      targetType: 'business',
      targetId: id,
      targetName: input.name,
      to: input.owner.name,
    });
    if (input.note) this.pushNote(id, input.note);
    return structuredClone(created);
  }

  async renewOwnerInvitation(id: string): Promise<AdminBusinessDetail> {
    await this.delay();
    const business = this.find(id);
    if (!business.ownerInvitation) throw failure(404, 'invitationNotFound');
    const now = new Date();
    business.ownerInvitation = {
      ...business.ownerInvitation,
      invitedBy: this.actor?.name ?? business.ownerInvitation.invitedBy,
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + OWNER_INVITATION_DAYS * DAY).toISOString(),
    };
    recordAdminAudit(this.actor, {
      action: 'business.owner_invited',
      targetType: 'business',
      targetId: business.id,
      targetName: business.name,
      to: business.ownerInvitation.name,
    });
    return structuredClone(business);
  }

  async listNotes(id: string): Promise<BusinessNote[]> {
    await this.delay();
    this.find(id);
    return structuredClone([...(this.notes.get(id) ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  async addNote(id: string, text: string): Promise<BusinessNote> {
    await this.delay();
    this.find(id);
    const trimmed = text.trim();
    if (!trimmed) throw failure(422, 'noteRequired');
    if (trimmed.length > NOTE_MAX) throw failure(422, 'noteTooLong');
    return structuredClone(this.pushNote(id, trimmed));
  }

  async resetOwnerPassword(userId: string): Promise<string> {
    await this.delay();
    if (!this.businesses.some((business) => business.owner.id === userId)) throw failure(404, 'userNotFound');
    // Same shape as the backend's: letters and digits, changed on sign-in.
    return `Cumavi${String(Math.floor(1000 + Math.random() * 9000))}`;
  }

  /** The notes map, so the next repository of this page load shares it. */
  notesState(): Map<string, BusinessNote[]> {
    return this.notes;
  }

  private pushNote(businessId: string, text: string): BusinessNote {
    const note: BusinessNote = {
      id: `note-new-${(counter += 1)}`,
      text,
      authorId: this.actor?.id ?? '',
      authorName: this.actor?.name ?? '',
      createdAt: new Date().toISOString(),
    };
    this.notes.set(businessId, [...(this.notes.get(businessId) ?? []), note]);
    return note;
  }

  async list({ q = '', status, type, department, activity, sort = 'recent', page, limit }: BusinessQuery): Promise<Page<AdminBusiness>> {
    await this.delay();
    const now = Date.now();
    const matching = this.businesses
      .filter((business) => !status || business.status === status)
      .filter((business) => !type || business.type === type)
      .filter((business) => !department || business.department === department)
      .filter((business) => !activity || matchesActivity(business, activity, now))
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
      .sort(compareBusinesses(sort));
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
    recordAdminAudit(this.actor, {
      action: 'business.suspended',
      targetType: 'business',
      targetId: business.id,
      targetName: business.name,
      reason: reason.trim(),
    });
  }

  async reactivate(id: string): Promise<void> {
    await this.delay();
    const business = this.find(id);
    business.status = 'active';
    business.suspendedAt = null;
    business.suspendedReason = null;
    recordAdminAudit(this.actor, {
      action: 'business.reactivated',
      targetType: 'business',
      targetId: business.id,
      targetName: business.name,
    });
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
    ownerInvitation: business.ownerInvitation,
    createdAt: business.createdAt,
    metrics: business.metrics,
  });
}
