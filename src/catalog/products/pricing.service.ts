import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { toCents } from '../../common/money/money';
import { ProductVariant } from '../entities/product-variant.entity';

/**
 * Precio vigente de una variante (PRO-R9), en este orden: precio de sucursal
 * para la variante → precio de sucursal para el producto → precio de la
 * variante → precio base del producto.
 */
@Injectable()
export class PricingService {
  constructor(
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
  ) {}

  /** `{variantId: centavos}`. Sin sucursal, ignora los precios de sucursal. */
  async resolveMany(
    branchId: string | null,
    variantIds: string[],
  ): Promise<Map<string, number>> {
    if (!variantIds.length) return new Map();
    const rows: Array<{ id: string; price: string }> =
      await this.variants.query(
        `SELECT v.id, COALESCE(bv.price, bp.price, v.price, p.base_price) AS price
       FROM product_variants v
       JOIN products p ON p.id = v.product_id
       LEFT JOIN branch_price_overrides bv
         ON bv.branch_id = $1 AND bv.variant_id = v.id
       LEFT JOIN branch_price_overrides bp
         ON bp.branch_id = $1 AND bp.product_id = v.product_id AND bp.variant_id IS NULL
       WHERE v.id = ANY($2)`,
        [branchId, [...new Set(variantIds)]],
      );
    return new Map(rows.map((row) => [row.id, toCents(row.price)]));
  }

  /** Precio de sucursal a nivel producto (o null), por producto. */
  async branchProductPrices(
    branchId: string | null,
    productIds: string[],
  ): Promise<Map<string, number>> {
    if (!branchId || !productIds.length) return new Map();
    const rows: Array<{ product_id: string; price: string }> =
      await this.variants.query(
        `SELECT product_id, price FROM branch_price_overrides
         WHERE branch_id = $1 AND variant_id IS NULL AND product_id = ANY($2)`,
        [branchId, productIds],
      );
    return new Map(rows.map((row) => [row.product_id, toCents(row.price)]));
  }
}
