import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Like, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { Category } from '../catalog/entities/category.entity';
import { AuditService } from '../common/audit/audit.service';
import { conflict, notFound, unprocessable } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import {
  cleanText,
  normalizeName,
  slugify,
  SLUG_PATTERN,
} from '../common/text/text';
import { FilesService } from '../files/files.service';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import {
  DEFAULT_PAYMENT_METHOD_NAMES,
  PaymentMethodType,
} from '../payments/payment-method.constants';
import {
  MembershipsService,
  MembershipSummaryDto,
} from '../team/memberships.service';
import { RolesService } from '../team/roles.service';
import { TenantContextService } from '../team/tenant-context.service';
import {
  DEFAULT_BRANCH_NAME,
  DEFAULT_CASH_REGISTER_NAME,
  TAX_ID_PATTERN,
} from './business.constants';
import {
  BusinessDto,
  BusinessSettingsDto,
  toBusinessDto,
  toSettingsDto,
} from './business.mappers';
import {
  RegisterBusinessDto,
  UpdateBusinessDto,
  UpdateBusinessSettingsDto,
} from './dtos/business.dtos';
import { Branch } from './entities/branch.entity';
import { BusinessSettings } from './entities/business-settings.entity';
import { Business } from './entities/business.entity';
import { CashRegister } from './entities/cash-register.entity';

export interface RegisteredBusinessDto {
  business: BusinessDto;
  membership: MembershipSummaryDto;
}

const MIN_BUSINESS_NAME = 3;

@Injectable()
export class BusinessesService {
  constructor(
    @InjectRepository(Business)
    private readonly businesses: Repository<Business>,
    @InjectRepository(BusinessSettings)
    private readonly settings: Repository<BusinessSettings>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(CashRegister)
    private readonly cashRegisters: Repository<CashRegister>,
    @InjectRepository(PaymentMethod)
    private readonly paymentMethods: Repository<PaymentMethod>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    private readonly roles: RolesService,
    private readonly memberships: MembershipsService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
    private readonly tenants: TenantContextService,
  ) {}

  /**
   * Registro del negocio (NEG-R3), todo en una transacción: negocio,
   * ajustes, sucursal principal, "Caja 1", métodos de pago, categorías,
   * roles desde plantillas y la membresía del dueño.
   */
  @Transactional()
  async register(
    userId: string,
    dto: RegisterBusinessDto,
  ): Promise<RegisteredBusinessDto> {
    if (dto.id) {
      const existing = await this.businesses.findOne({ where: { id: dto.id } });
      if (existing) {
        if (existing.owner_user_id !== userId) {
          throw conflict('conflict', 'Business id already in use');
        }
        return this.registeredResult(existing, userId);
      }
    }

    const name = cleanText(dto.name);
    if (name.length < MIN_BUSINESS_NAME) {
      throw unprocessable('businessNameTooShort', 'Business name is too short');
    }
    const taxId = dto.taxId?.trim() || null;
    if (taxId && !TAX_ID_PATTERN.test(taxId)) {
      throw unprocessable('invalidTaxId', 'NIT must have 5 to 15 digits');
    }
    const categoryNames = this.validCategoryNames(dto.categoryNames);
    const methodTypes = this.validPaymentMethods(dto.paymentMethods);
    const city = dto.city ? cleanText(dto.city) : null;

    const business = await this.businesses.save(
      this.businesses.create({
        ...(dto.id && { id: dto.id }),
        slug: await this.availableSlug(slugify(name)),
        name,
        type: dto.type,
        department: dto.department,
        city,
        nit: taxId,
        owner_user_id: userId,
      }),
    );

    await this.settings.insert({ business_id: business.id });

    const branchName = cleanText(dto.branchName || DEFAULT_BRANCH_NAME);
    const branch = await this.branches.save(
      this.branches.create({
        business_id: business.id,
        name: branchName,
        name_normalized: normalizeName(branchName),
        code: 'C1',
        department: dto.department,
        city,
        is_default: true,
      }),
    );

    await this.cashRegisters.insert({
      business_id: business.id,
      branch_id: branch.id,
      name: DEFAULT_CASH_REGISTER_NAME,
      name_normalized: normalizeName(DEFAULT_CASH_REGISTER_NAME),
    });

    await this.paymentMethods.insert(
      methodTypes.map((type, index) => ({
        business_id: business.id,
        type,
        name: DEFAULT_PAYMENT_METHOD_NAMES[type],
        name_normalized: normalizeName(DEFAULT_PAYMENT_METHOD_NAMES[type]),
        is_cash: type === 'cash',
        sort_order: index,
      })),
    );

    await this.categories.insert(
      categoryNames.map((categoryName, index) => ({
        business_id: business.id,
        name: categoryName,
        name_normalized: normalizeName(categoryName),
        sort_order: index,
      })),
    );

    const roles = await this.roles.createFromTemplates(business.id);
    await this.memberships.add({
      businessId: business.id,
      userId,
      roleId: roles.get('admin')!.id,
      isOwner: true,
      allBranches: true,
    });

    if (dto.logoFileId) {
      await this.attachLogo(business, dto.logoFileId, userId);
    }

    await this.audit.log({
      businessId: business.id,
      userId,
      action: 'business.created',
      entity: 'business',
      entityId: business.id,
      data: { slug: business.slug },
    });

    return this.registeredResult(business, userId);
  }

  async getCurrent(ctx: TenantContext): Promise<BusinessDto> {
    return this.toDto(await this.find(ctx.businessId));
  }

  @Transactional()
  async update(
    ctx: TenantContext,
    dto: UpdateBusinessDto,
  ): Promise<BusinessDto> {
    const business = await this.find(ctx.businessId);
    const changes: Record<string, unknown> = {};

    if (dto.name !== undefined) {
      const name = cleanText(dto.name);
      if (name.length < MIN_BUSINESS_NAME) {
        throw unprocessable(
          'businessNameTooShort',
          'Business name is too short',
        );
      }
      business.name = name;
    }
    if (dto.type !== undefined) business.type = dto.type;
    if (dto.department !== undefined) business.department = dto.department;
    if (dto.city !== undefined) {
      business.city = dto.city ? cleanText(dto.city) : null;
    }
    if (dto.taxId !== undefined) {
      const taxId = dto.taxId?.trim() || null;
      if (taxId && !TAX_ID_PATTERN.test(taxId)) {
        throw unprocessable('invalidTaxId', 'NIT must have 5 to 15 digits');
      }
      if (taxId !== business.nit)
        changes.nit = { from: business.nit, to: taxId };
      business.nit = taxId;
    }
    if (dto.slug !== undefined) {
      const slug = dto.slug.trim().toLowerCase();
      if (!SLUG_PATTERN.test(slug)) {
        throw unprocessable('validationFailed', 'Invalid slug', {
          fields: { slug: ['3-40 lowercase letters, digits or single dashes'] },
        });
      }
      if (slug !== business.slug)
        changes.slug = { from: business.slug, to: slug };
      business.slug = slug;
    }
    if (dto.logoFileId !== undefined) {
      if (dto.logoFileId) {
        await this.attachLogo(business, dto.logoFileId, ctx.userId);
      } else {
        business.logo_file_id = null;
      }
    }

    await this.businesses.save(business);

    if (Object.keys(changes).length) {
      await this.audit.log({
        businessId: business.id,
        userId: ctx.userId,
        action: 'business.updated',
        entity: 'business',
        entityId: business.id,
        data: changes,
      });
    }
    return this.toDto(business);
  }

  async getSettings(ctx: TenantContext): Promise<BusinessSettingsDto> {
    const settings = await this.settings.findOneByOrFail({
      business_id: ctx.businessId,
    });
    return toSettingsDto(settings);
  }

  async updateSettings(
    ctx: TenantContext,
    dto: UpdateBusinessSettingsDto,
  ): Promise<BusinessSettingsDto> {
    const settings = await this.settings.findOneByOrFail({
      business_id: ctx.businessId,
    });
    if (dto.costUpdateMode !== undefined) {
      settings.cost_update_mode = dto.costUpdateMode;
    }
    if (dto.returnWindowDays !== undefined) {
      settings.return_window_days = dto.returnWindowDays;
    }
    if (dto.lowStockThreshold !== undefined) {
      settings.low_stock_threshold = dto.lowStockThreshold;
    }
    if (dto.allowSaleWithoutSession !== undefined) {
      settings.allow_sale_without_session = dto.allowSaleWithoutSession;
    }
    return toSettingsDto(await this.settings.save(settings));
  }

  /**
   * Superadmin: suspender o reactivar (corta el acceso de todo el equipo).
   * El cache de contexto se invalida después del commit y antes de
   * responder, para que la siguiente petición ya vea el estado nuevo.
   */
  async setStatus(
    businessId: string,
    status: 'active' | 'suspended',
    actor: { userId: string; reason?: string },
  ): Promise<BusinessDto> {
    const business = await this.saveStatus(businessId, status, actor);
    await this.tenants.invalidate({ businessId });
    return this.toDto(business);
  }

  @Transactional()
  private async saveStatus(
    businessId: string,
    status: 'active' | 'suspended',
    actor: { userId: string; reason?: string },
  ): Promise<Business> {
    const business = await this.find(businessId);
    business.status = status;
    business.suspended_reason =
      status === 'suspended' ? (actor.reason ?? null) : null;
    await this.businesses.save(business);
    await this.audit.log({
      businessId,
      userId: actor.userId,
      action:
        status === 'suspended' ? 'business.suspended' : 'business.reactivated',
      entity: 'business',
      entityId: businessId,
      data: actor.reason ? { reason: actor.reason } : undefined,
    });
    return business;
  }

  async toDto(business: Business): Promise<BusinessDto> {
    const urls = await this.files.urlsByIds([business.logo_file_id]);
    return toBusinessDto(
      business,
      business.logo_file_id ? (urls.get(business.logo_file_id) ?? null) : null,
    );
  }

  private async find(id: string): Promise<Business> {
    const business = await this.businesses.findOne({ where: { id } });
    if (!business) throw notFound('businessNotFound', 'Business not found');
    return business;
  }

  private async registeredResult(
    business: Business,
    userId: string,
  ): Promise<RegisteredBusinessDto> {
    const memberships = await this.memberships.listForUser(userId);
    const membership = memberships.find((m) => m.business.id === business.id);
    if (!membership) {
      throw conflict('conflict', 'Business belongs to another user');
    }
    return { business: await this.toDto(business), membership };
  }

  private validCategoryNames(names: string[]): string[] {
    const unique = new Map<string, string>();
    for (const raw of names) {
      const name = cleanText(raw);
      if (name.length < 2 || name.length > 30) {
        throw unprocessable(
          'categoryNameInvalid',
          'Category names need 2 to 30 characters',
          {
            name: raw,
          },
        );
      }
      if (!unique.has(normalizeName(name)))
        unique.set(normalizeName(name), name);
    }
    if (!unique.size) {
      throw unprocessable(
        'salesCategoryRequired',
        'Choose at least one category',
      );
    }
    return [...unique.values()];
  }

  /** Al menos uno elegido; el efectivo siempre existe (PAG-R2). */
  private validPaymentMethods(types: PaymentMethodType[]): PaymentMethodType[] {
    if (!types.length) {
      throw unprocessable(
        'paymentMethodRequired',
        'Choose at least one payment method',
      );
    }
    return [...new Set<PaymentMethodType>(['cash', ...types])];
  }

  /** `base`, `base-2`, `base-3`… el primero libre. */
  private async availableSlug(base: string): Promise<string> {
    const taken = new Set(
      (
        await this.businesses.find({
          where: { slug: Like(`${base}%`) },
          select: { slug: true },
        })
      ).map((b) => b.slug),
    );
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      const suffix = `-${n}`;
      const candidate = `${base.slice(0, 40 - suffix.length)}${suffix}`;
      if (!taken.has(candidate)) return candidate;
    }
  }

  private async attachLogo(
    business: Business,
    fileId: string,
    userId: string,
  ): Promise<void> {
    const file = await this.files.findAttachable(fileId, {
      userId,
      businessId: business.id,
    });
    if (!file.business_id) {
      await this.files.assignToBusiness(file.id, business.id);
    }
    business.logo_file_id = file.id;
    await this.businesses.update(business.id, { logo_file_id: file.id });
  }
}
