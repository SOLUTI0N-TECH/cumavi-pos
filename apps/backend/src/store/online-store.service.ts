import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { notFound, unprocessable } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { cleanText, nationalNumber, toBolivianE164 } from '../common/text/text';
import { Branch } from '../business/entities/branch.entity';
import { Business } from '../business/entities/business.entity';
import { FilesService } from '../files/files.service';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { UpdateOnlineStoreDto } from './dtos/store.dtos';
import { OnlineStore } from './entities/online-store.entity';
import { hhmm, isOpenAt } from './opening-hours';

export interface StoreBranchDto {
  id: string;
  name: string;
  code: string;
  sellsOnline: boolean;
  pickupEnabled: boolean;
  deliveryEnabled: boolean;
  openingHours: Array<{ weekday: number; opens: string; closes: string }>;
}

export interface OnlineStoreDto {
  isEnabled: boolean;
  slug: string;
  tagline: string | null;
  bannerUrl: string | null;
  /** Número nacional (8 dígitos). */
  whatsapp: string | null;
  deliveryBranchId: string | null;
  deliveryNote: string | null;
  acceptOutsideHours: boolean;
  showOutOfStock: boolean;
  branches: StoreBranchDto[];
}

/** Tienda pública resuelta: negocio activo y tienda habilitada (ECO-R1). */
export interface PublicStoreContext {
  business: Business;
  store: OnlineStore;
  /** Sucursales activas que venden en línea, con su horario. */
  branches: Branch[];
}

/** Configuración de la tienda en línea (docs/modulos/ecommerce.md §2). */
@Injectable()
export class OnlineStoreService {
  constructor(
    @InjectRepository(OnlineStore)
    private readonly stores: Repository<OnlineStore>,
    @InjectRepository(Business)
    private readonly businesses: Repository<Business>,
    @InjectRepository(Branch)
    private readonly branches: Repository<Branch>,
    @InjectRepository(PaymentMethod)
    private readonly methods: Repository<PaymentMethod>,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  async get(ctx: TenantContext): Promise<OnlineStoreDto> {
    const store = await this.findOrDefault(ctx.businessId);
    const business = await this.businesses.findOneByOrFail({
      id: ctx.businessId,
    });
    const branches = await this.branches.find({
      where: { business_id: ctx.businessId, is_active: true },
      relations: { opening_hours: true },
      order: { is_default: 'DESC', name: 'ASC' },
    });
    const banner = await this.files.urlsByIds([store.banner_file_id]);
    return {
      isEnabled: store.is_enabled,
      slug: business.slug,
      tagline: store.tagline,
      bannerUrl: store.banner_file_id
        ? (banner.get(store.banner_file_id) ?? null)
        : null,
      whatsapp: store.whatsapp ? nationalNumber(store.whatsapp) : null,
      deliveryBranchId: store.delivery_branch_id,
      deliveryNote: store.delivery_note,
      acceptOutsideHours: store.accept_outside_hours,
      showOutOfStock: store.show_out_of_stock,
      branches: branches.map((branch) => ({
        id: branch.id,
        name: branch.name,
        code: branch.code,
        sellsOnline: branch.sells_online,
        pickupEnabled: branch.pickup_enabled,
        deliveryEnabled: branch.delivery_enabled,
        openingHours: [...branch.opening_hours]
          .sort(
            (a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens),
          )
          .map((h) => ({
            weekday: h.weekday,
            opens: hhmm(h.opens),
            closes: hhmm(h.closes),
          })),
      })),
    };
  }

  /**
   * Para habilitar hace falta cómo entregar (una sucursal con retiro o una
   * que despache) y un método de pago en línea.
   */
  @Transactional()
  async update(
    ctx: TenantContext,
    dto: UpdateOnlineStoreDto,
  ): Promise<OnlineStoreDto> {
    const store = await this.findOrDefault(ctx.businessId);
    if (dto.tagline !== undefined) {
      store.tagline = dto.tagline ? cleanText(dto.tagline) || null : null;
    }
    if (dto.deliveryNote !== undefined) {
      store.delivery_note = dto.deliveryNote
        ? cleanText(dto.deliveryNote) || null
        : null;
    }
    if (dto.whatsapp !== undefined) {
      store.whatsapp = null;
      if (dto.whatsapp) {
        store.whatsapp = toBolivianE164(dto.whatsapp);
        if (!store.whatsapp) {
          throw unprocessable('invalidMobileNumber', 'Invalid WhatsApp number');
        }
      }
    }
    if (dto.bannerFileId !== undefined) {
      if (dto.bannerFileId) {
        await this.files.findAttachable(dto.bannerFileId, {
          userId: ctx.userId,
          businessId: ctx.businessId,
        });
      }
      store.banner_file_id = dto.bannerFileId;
    }
    if (dto.deliveryBranchId !== undefined) {
      if (dto.deliveryBranchId) {
        const branch = await this.branches.findOne({
          where: { id: dto.deliveryBranchId, business_id: ctx.businessId },
        });
        if (!branch || !branch.is_active) {
          throw notFound('branchNotFound', 'Branch not found');
        }
      }
      store.delivery_branch_id = dto.deliveryBranchId;
    }
    if (dto.acceptOutsideHours !== undefined) {
      store.accept_outside_hours = dto.acceptOutsideHours;
    }
    if (dto.showOutOfStock !== undefined) {
      store.show_out_of_stock = dto.showOutOfStock;
    }
    if (dto.isEnabled !== undefined) store.is_enabled = dto.isEnabled;
    if (store.is_enabled) await this.assertCanSell(ctx.businessId, store);

    await this.stores.save(store);
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'store.updated',
      entity: 'online_store',
      entityId: ctx.businessId,
      data: { ...dto },
    });
    return this.get(ctx);
  }

  /** ECO-R1: negocio activo y tienda habilitada, si no `storeDisabled`. */
  async resolvePublic(slug: string): Promise<PublicStoreContext> {
    const business = await this.businesses.findOne({ where: { slug } });
    const store = business
      ? await this.stores.findOne({ where: { business_id: business.id } })
      : null;
    if (!business || business.status !== 'active' || !store?.is_enabled) {
      throw notFound('storeDisabled', 'Store not found', { slug });
    }
    const branches = await this.branches.find({
      where: { business_id: business.id, is_active: true, sells_online: true },
      relations: { opening_hours: true },
      order: { is_default: 'DESC', name: 'ASC' },
    });
    return { business, store, branches };
  }

  /** Tiendas habilitadas (directorio de la web). */
  async enabledStores(): Promise<
    Array<{ business: Business; store: OnlineStore }>
  > {
    const rows = await this.stores.find({
      where: { is_enabled: true, business: { status: 'active' } },
      relations: { business: true },
      order: { business: { name: 'ASC' } },
    });
    return rows.map((store) => ({ business: store.business, store }));
  }

  isOpen(branch: Branch, timeZone: string, now = new Date()): boolean {
    return isOpenAt(branch.opening_hours ?? [], now, timeZone);
  }

  private async findOrDefault(businessId: string): Promise<OnlineStore> {
    return (
      (await this.stores.findOne({ where: { business_id: businessId } })) ??
      this.stores.create({
        business_id: businessId,
        is_enabled: false,
        tagline: null,
        banner_file_id: null,
        whatsapp: null,
        delivery_branch_id: null,
        delivery_note: null,
        accept_outside_hours: true,
        show_out_of_stock: false,
      })
    );
  }

  private async assertCanSell(businessId: string, store: OnlineStore) {
    const [{ pickup, delivery }]: Array<{ pickup: number; delivery: number }> =
      await this.branches.query(
        `SELECT
           COUNT(*) FILTER (WHERE pickup_enabled)::int AS pickup,
           COUNT(*) FILTER (WHERE delivery_enabled AND id = $2)::int AS delivery
         FROM branches
         WHERE business_id = $1 AND is_active AND sells_online
           AND deleted_at IS NULL`,
        [businessId, store.delivery_branch_id],
      );
    if (!pickup && !delivery) {
      throw unprocessable(
        'onlineFulfillmentRequired',
        'Enable pickup in a branch or choose a delivery branch',
      );
    }
    const methods = await this.methods.count({
      where: { business_id: businessId, is_active: true, show_online: true },
    });
    if (!methods) {
      throw unprocessable(
        'onlinePaymentMethodRequired',
        'Show at least one payment method online',
      );
    }
  }
}
