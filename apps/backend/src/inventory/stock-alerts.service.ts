import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { centsToNumber, toCents } from '../common/money/money';
import { nationalNumber } from '../common/text/text';
import {
  activeBranch,
  can,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { ProductReader } from '../catalog/products/product-reader.service';
import { ProductsService } from '../catalog/products/products.service';
import type { ReorderQuery, SetMinStockDto } from './dtos/inventory.dtos';
import { BranchStock } from './entities/branch-stock.entity';
import { StockService } from './stock.service';
import { suggestedQuantity } from './stock-rules';

export interface MinStockDto {
  productId: string;
  variantId: string;
  quantity: number;
  minStock: number | null;
}

export interface ReorderItemDto {
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string | null;
  sku: string | null;
  quantity: number;
  minStock: number;
  /** De dónde sale el mínimo: la variante o el umbral del negocio. */
  minSource: 'variant' | 'business';
  /** Pendiente de órdenes de compra confirmadas para esta sucursal. */
  incoming: number;
  suggestedQuantity: number;
  /** Solo con `product.view_cost`. */
  lastUnitCost?: number | null;
  lastPurchasedAt: string | null;
}

export interface ReorderListDto {
  threshold: number;
  count: number;
  groups: Array<{
    supplier: { id: string; name: string; phone: string | null } | null;
    items: ReorderItemDto[];
  }>;
}

const REORDER_LIMIT = 500;

/** Stock mínimo por variante y lista de reposición (INV-R10). */
@Injectable()
export class StockAlertsService {
  constructor(
    @InjectRepository(BranchStock)
    private readonly rows: Repository<BranchStock>,
    private readonly stock: StockService,
    private readonly products: ProductsService,
    private readonly reader: ProductReader,
    private readonly audit: AuditService,
  ) {}

  /** Fija o quita (null) el mínimo de cada variante en la sucursal activa. */
  @Transactional()
  async setMinimums(
    ctx: TenantContext,
    dto: SetMinStockDto,
  ): Promise<MinStockDto[]> {
    const branchId = activeBranch(ctx);
    const resolved: Array<{
      productId: string;
      variantId: string;
      minStock: number | null;
    }> = [];
    for (const item of dto.items) {
      const variant = await this.products.resolveVariant(
        ctx,
        item.productId,
        item.variantId,
      );
      resolved.push({
        productId: item.productId,
        variantId: variant.id,
        minStock: item.minStock ?? null,
      });
    }
    const saved = await this.stock.setMinimums(
      ctx.businessId,
      branchId,
      resolved,
    );
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'stock.min_changed',
      entity: 'branch',
      entityId: branchId,
      data: {
        items: resolved.map((item) => ({
          variantId: item.variantId,
          minStock: item.minStock,
        })),
      },
    });
    return saved.map((row, i) => ({
      productId: resolved[i].productId,
      variantId: row.variantId,
      quantity: row.quantity,
      minStock: row.minStock,
    }));
  }

  /**
   * Lo que hay que reponer en la sucursal activa: variantes en su mínimo (o
   * en el umbral del negocio, si no tienen uno) o por debajo, agrupadas por
   * el último proveedor que las vendió. Agotadas primero.
   */
  async reorder(
    ctx: TenantContext,
    query: ReorderQuery,
  ): Promise<ReorderListDto> {
    const branchId = activeBranch(ctx);
    const threshold = await this.reader.lowStockThreshold(ctx.businessId);
    const params: unknown[] = [ctx.businessId, branchId, threshold];
    const where = [
      'v.business_id = $1',
      'v.deleted_at IS NULL',
      'v.is_active',
      'p.deleted_at IS NULL',
      'p.is_active',
      // La variante por defecto solo cuenta en productos simples.
      'v.is_default = NOT p.has_variants',
      'bs.quantity <= COALESCE(bs.min_stock, $3)',
    ];
    if (query.categoryId) {
      params.push(query.categoryId);
      where.push(`p.category_id = $${params.length}`);
    }
    if (query.supplierId) {
      params.push(query.supplierId);
      where.push(`last.supplier_id = $${params.length}`);
    }
    params.push(REORDER_LIMIT);

    const rows: Array<{
      variant_id: string;
      product_id: string;
      product_name: string;
      label: string;
      sku: string | null;
      quantity: number;
      min_stock: number | null;
      incoming: number;
      supplier_id: string | null;
      supplier_name: string | null;
      supplier_phone: string | null;
      last_cost: string | null;
      last_at: Date | null;
    }> = await this.rows.query(
      `WITH incoming AS (
         SELECT l.variant_id,
                SUM(l.quantity_ordered - l.quantity_received)::int AS qty
         FROM purchase_order_lines l
         JOIN purchase_orders o ON o.id = l.purchase_order_id
         WHERE o.business_id = $1 AND o.branch_id = $2
           AND o.status IN ('confirmed', 'partially_received')
         GROUP BY l.variant_id
       ), last AS (
         SELECT DISTINCT ON (l.variant_id)
                l.variant_id, o.supplier_id, l.unit_cost_effective, o.confirmed_at
         FROM purchase_order_lines l
         JOIN purchase_orders o ON o.id = l.purchase_order_id
         WHERE o.business_id = $1 AND o.status NOT IN ('draft', 'cancelled')
         ORDER BY l.variant_id, o.confirmed_at DESC NULLS LAST, o.created_at DESC
       )
       SELECT v.id AS variant_id, v.product_id, p.name AS product_name, v.label,
              COALESCE(vc.code, pc.code) AS sku,
              bs.quantity, bs.min_stock,
              COALESCE(i.qty, 0) AS incoming,
              last.supplier_id, s.name AS supplier_name,
              s.phone_e164 AS supplier_phone,
              last.unit_cost_effective AS last_cost, last.confirmed_at AS last_at
       FROM branch_stock bs
       JOIN product_variants v ON v.id = bs.variant_id
       JOIN products p ON p.id = v.product_id
       LEFT JOIN incoming i ON i.variant_id = v.id
       LEFT JOIN last ON last.variant_id = v.id
       LEFT JOIN suppliers s ON s.id = last.supplier_id
       LEFT JOIN product_codes vc
         ON vc.variant_id = v.id AND vc.kind = 'sku'
       LEFT JOIN product_codes pc
         ON pc.product_id = p.id AND pc.variant_id IS NULL AND pc.kind = 'sku'
       WHERE bs.branch_id = $2 AND ${where.join(' AND ')}
       ORDER BY (bs.quantity <= 0) DESC,
                bs.quantity::float / GREATEST(COALESCE(bs.min_stock, $3), 1),
                p.name, v.label
       LIMIT $${params.length}`,
      params,
    );

    const viewCost = can(ctx, 'product.view_cost');
    const groups = new Map<string, ReorderListDto['groups'][number]>();
    for (const row of rows) {
      const minStock = row.min_stock ?? threshold;
      const key = row.supplier_id ?? '';
      if (!groups.has(key)) {
        groups.set(key, {
          supplier: row.supplier_id
            ? {
                id: row.supplier_id,
                name: row.supplier_name ?? '',
                phone: row.supplier_phone
                  ? nationalNumber(row.supplier_phone)
                  : null,
              }
            : null,
          items: [],
        });
      }
      groups.get(key)!.items.push({
        productId: row.product_id,
        variantId: row.variant_id,
        productName: row.product_name,
        variantLabel: row.label || null,
        sku: row.sku,
        quantity: row.quantity,
        minStock,
        minSource: row.min_stock === null ? 'business' : 'variant',
        incoming: row.incoming,
        suggestedQuantity: suggestedQuantity(
          row.quantity,
          minStock,
          row.incoming,
        ),
        ...(viewCost && {
          lastUnitCost:
            row.last_cost === null
              ? null
              : centsToNumber(toCents(row.last_cost)),
        }),
        lastPurchasedAt: row.last_at ? row.last_at.toISOString() : null,
      });
    }
    // Con proveedor primero (por nombre); lo que nunca se compró, al final.
    const ordered = [...groups.values()].sort((a, b) =>
      a.supplier === null
        ? 1
        : b.supplier === null
          ? -1
          : a.supplier.name.localeCompare(b.supplier.name, 'es'),
    );
    return { threshold, count: rows.length, groups: ordered };
  }
}
