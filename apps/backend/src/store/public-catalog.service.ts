import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { Paginated } from '../common/dtos/pagination.dto';
import { notFound } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { normalizeName } from '../common/text/text';
import { Branch } from '../business/entities/branch.entity';
import { Category } from '../catalog/entities/category.entity';
import {
  ProductDto,
  ProductReader,
} from '../catalog/products/product-reader.service';
import { escapeLike } from '../catalog/products/product-rules';
import { FilesService } from '../files/files.service';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import {
  type ApiPaymentMethodType,
  toApiPaymentMethodType,
} from '../payments/payment-method.constants';
import { PublicProductsQuery } from './dtos/store.dtos';
import {
  OnlineStoreService,
  type PublicStoreContext,
} from './online-store.service';
import { hhmm } from './opening-hours';

export interface PublicBranchDto {
  id: string;
  name: string;
  zone: string | null;
  city: string | null;
  address: string | null;
  location: { lat: number; lng: number } | null;
  pickupEnabled: boolean;
  isDeliveryBranch: boolean;
  openingHours: Array<{ day: number; opens: string; closes: string }>;
  isOpen: boolean;
}

export interface PublicStoreDto {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  bannerUrl: string | null;
  department: string;
  city: string | null;
  /** Internacional sin `+` (para wa.me): `59176543210`. */
  whatsapp: string | null;
  timeZone: string;
  currency: string;
  acceptOutsideHours: boolean;
  deliveryNote: string | null;
  fulfillment: Array<'pickup' | 'delivery'>;
  deliveryBranchId: string | null;
  branches: PublicBranchDto[];
  paymentMethods: Array<{
    id: string;
    name: string;
    type: ApiPaymentMethodType;
    details: string | null;
    qrUrl: string | null;
  }>;
  categories: Array<{ id: string; name: string }>;
}

export interface PublicStoreSummaryDto {
  slug: string;
  name: string;
  tagline: string | null;
  logoUrl: string | null;
  department: string;
  city: string | null;
}

/** Producto tal como lo ve el cliente: sin costo ni datos internos (ECO-R2). */
export interface PublicProductDto {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  price: number;
  description: string;
  images: Array<{ id: string; src: string; thumbSrc: string | null }>;
  options: Array<{ name: string; values: string[] }>;
  variants: Array<{
    id: string;
    optionValues: Record<string, string>;
    price: number;
    stock: number;
    imageId: string | null;
  }>;
  /** Stock en la sucursal elegida (suma de variantes si tiene). */
  stock: number;
  createdAt: string;
}

/** API pública de la tienda (docs/modulos/ecommerce.md §7). */
@Injectable()
export class PublicCatalogService {
  constructor(
    private readonly stores: OnlineStoreService,
    private readonly reader: ProductReader,
    private readonly files: FilesService,
    @InjectRepository(PaymentMethod)
    private readonly methods: Repository<PaymentMethod>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  async directory(): Promise<PublicStoreSummaryDto[]> {
    const rows = await this.stores.enabledStores();
    const logos = await this.files.urlsByIds(
      rows.map((r) => r.business.logo_file_id),
    );
    return rows.map(({ business, store }) => ({
      slug: business.slug,
      name: business.name,
      tagline: store.tagline,
      logoUrl: business.logo_file_id
        ? (logos.get(business.logo_file_id) ?? null)
        : null,
      department: business.department,
      city: business.city,
    }));
  }

  async store(slug: string): Promise<PublicStoreDto> {
    const resolved = await this.stores.resolvePublic(slug);
    const { business, store, branches } = resolved;
    const methods = await this.methods.find({
      where: { business_id: business.id, is_active: true, show_online: true },
      order: { sort_order: 'ASC' },
    });
    const categories = await this.categories.find({
      where: { business_id: business.id, is_archived: false },
      order: { sort_order: 'ASC' },
    });
    const files = await this.files.urlsByIds([
      business.logo_file_id,
      store.banner_file_id,
      ...methods.map((m) => m.qr_file_id),
    ]);
    const url = (id: string | null) => (id ? (files.get(id) ?? null) : null);
    const deliveryBranch = this.deliveryBranch(resolved);
    const pickup = branches.some((b) => b.pickup_enabled);
    return {
      id: business.id,
      slug: business.slug,
      name: business.name,
      tagline: store.tagline,
      logoUrl: url(business.logo_file_id),
      bannerUrl: url(store.banner_file_id),
      department: business.department,
      city: business.city,
      whatsapp: store.whatsapp ? store.whatsapp.replace('+', '') : null,
      timeZone: business.timezone,
      currency: business.currency,
      acceptOutsideHours: store.accept_outside_hours,
      deliveryNote: store.delivery_note,
      fulfillment: [
        ...(pickup ? (['pickup'] as const) : []),
        ...(deliveryBranch ? (['delivery'] as const) : []),
      ],
      deliveryBranchId: deliveryBranch?.id ?? null,
      branches: branches.map((branch) => ({
        id: branch.id,
        name: branch.name,
        zone: branch.zone,
        city: branch.city,
        address: branch.address,
        location:
          branch.lat !== null && branch.lng !== null
            ? { lat: Number(branch.lat), lng: Number(branch.lng) }
            : null,
        pickupEnabled: branch.pickup_enabled,
        isDeliveryBranch: branch.id === deliveryBranch?.id,
        openingHours: [...branch.opening_hours]
          .sort(
            (a, b) => a.weekday - b.weekday || a.opens.localeCompare(b.opens),
          )
          .map((h) => ({
            day: h.weekday,
            opens: hhmm(h.opens),
            closes: hhmm(h.closes),
          })),
        isOpen: this.stores.isOpen(branch, business.timezone),
      })),
      paymentMethods: methods.map((m) => ({
        id: m.id,
        name: m.name,
        type: toApiPaymentMethodType(m.type),
        details: m.details,
        qrUrl: url(m.qr_file_id),
      })),
      categories: categories.map((c) => ({ id: c.id, name: c.name })),
    };
  }

  async products(
    slug: string,
    query: PublicProductsQuery,
  ): Promise<Paginated<PublicProductDto>> {
    const resolved = await this.stores.resolvePublic(slug);
    const branch = this.branchFor(resolved, query.branchId);
    const page = query.page ?? 1;
    const limit = query.limit ?? 48;
    const params: unknown[] = [resolved.business.id, branch.id];
    const filters: string[] = [];
    if (query.categoryId) {
      params.push(query.categoryId);
      filters.push(`p.category_id = $${params.length}`);
    }
    const q = query.q ? normalizeName(query.q) : '';
    if (q) {
      params.push(`%${escapeLike(q)}%`);
      filters.push(`p.search_text LIKE $${params.length}`);
    }
    if (!resolved.store.show_out_of_stock) {
      filters.push(`EXISTS (
        SELECT 1 FROM branch_stock bs
        JOIN product_variants v ON v.id = bs.variant_id
        WHERE bs.product_id = p.id AND bs.branch_id = $2 AND bs.quantity > 0
          AND v.deleted_at IS NULL AND v.is_active)`);
    }
    const where = `p.business_id = $1 AND p.deleted_at IS NULL AND p.is_active
      AND p.show_online AND NOT c.is_archived
      ${filters.map((f) => `AND ${f}`).join(' ')}`;
    const [{ total }]: Array<{ total: number }> = await this.categories.query(
      `SELECT COUNT(*)::int AS total FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE ${where} AND $2::uuid IS NOT NULL`,
      params,
    );
    const rows: Array<{ id: string }> = await this.categories.query(
      `SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id
       WHERE ${where} AND $2::uuid IS NOT NULL
       ORDER BY p.created_at DESC, p.id
       LIMIT ${limit} OFFSET ${(page - 1) * limit}`,
      params,
    );
    const items = await this.read(
      resolved,
      branch.id,
      rows.map((r) => r.id),
    );
    return { items, total, page, limit };
  }

  async product(
    slug: string,
    productSlug: string,
    branchId?: string,
  ): Promise<PublicProductDto> {
    const resolved = await this.stores.resolvePublic(slug);
    const branch = this.branchFor(resolved, branchId);
    const [row]: Array<{ id: string }> = await this.categories.query(
      `SELECT p.id FROM products p JOIN categories c ON c.id = p.category_id
       WHERE p.business_id = $1 AND p.slug = $2 AND p.deleted_at IS NULL
         AND p.is_active AND p.show_online AND NOT c.is_archived`,
      [resolved.business.id, productSlug],
    );
    if (!row) {
      throw notFound('productNotFound', 'Product not found', { productSlug });
    }
    const [product] = await this.read(resolved, branch.id, [row.id]);
    return product;
  }

  /** Sucursal elegida (debe vender en línea) o la que despacha o la primera. */
  branchFor(resolved: PublicStoreContext, branchId?: string): Branch {
    if (branchId) {
      const branch = resolved.branches.find((b) => b.id === branchId);
      if (!branch) throw notFound('branchNotFound', 'Branch not found');
      return branch;
    }
    const branch = this.deliveryBranch(resolved) ?? resolved.branches[0];
    if (!branch) {
      throw notFound('storeDisabled', 'Store has no online branches');
    }
    return branch;
  }

  deliveryBranch(resolved: PublicStoreContext): Branch | null {
    return (
      resolved.branches.find(
        (b) => b.id === resolved.store.delivery_branch_id && b.delivery_enabled,
      ) ?? null
    );
  }

  /** Lee con el lector del catálogo y deja solo los campos públicos. */
  private async read(
    resolved: PublicStoreContext,
    branchId: string,
    ids: string[],
  ): Promise<PublicProductDto[]> {
    const ctx: TenantContext = {
      userId: '00000000-0000-0000-0000-000000000000',
      businessId: resolved.business.id,
      membershipId: '',
      isOwner: false,
      permissions: new Set(),
      branchIds: new Set([branchId]),
      branchId,
    };
    const products = await this.reader.read(ctx, ids, { branchId });
    const byId = new Map(products.map((p) => [p.id, p]));
    return ids
      .map((id) => byId.get(id))
      .filter((p): p is ProductDto => !!p)
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        categoryId: p.categoryId,
        price: p.salePrice,
        description: p.description,
        images: p.images.map((image) => ({
          id: image.id,
          src: image.url,
          thumbSrc: image.thumbUrl,
        })),
        options: p.options,
        variants: p.variants
          .filter((v) => v.isActive)
          .map((v) => ({
            id: v.id,
            optionValues: v.optionValues,
            price: v.price,
            stock: Math.max(v.stock, 0),
            imageId: v.imageId,
          })),
        stock: Math.max(p.stock, 0),
        createdAt: p.createdAt,
      }));
  }
}
