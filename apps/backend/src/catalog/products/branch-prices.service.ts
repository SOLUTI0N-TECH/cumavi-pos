import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { notFound } from '../../common/errors/app-error';
import { fromCents, toCents } from '../../common/money/money';
import {
  assertBranch,
  type TenantContext,
} from '../../common/tenancy/tenant-context';
import { BranchesService } from '../../business/branches.service';
import { BranchPriceOverride } from '../entities/branch-price-override.entity';
import { ProductVariant } from '../entities/product-variant.entity';
import { BranchPriceItemDto } from './dtos/product.dtos';
import { assertPrices } from './product-rules';
import { ProductsService } from './products.service';

/** Precios propios de una sucursal (PRO-R9). */
@Injectable()
export class BranchPricesService {
  constructor(
    @InjectRepository(BranchPriceOverride)
    private readonly prices: Repository<BranchPriceOverride>,
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
    private readonly products: ProductsService,
    private readonly branches: BranchesService,
  ) {}

  /** Fija o quita (`price: null`) precios de producto o de variante. */
  @Transactional()
  async set(
    ctx: TenantContext,
    branchId: string,
    items: BranchPriceItemDto[],
  ): Promise<void> {
    assertBranch(ctx, branchId);
    await this.branches.findOwned(ctx, branchId);
    await this.products.findManyOwned(ctx, [
      ...new Set(items.map((i) => i.productId)),
    ]);

    const variantIds = items
      .map((i) => i.variantId)
      .filter((id): id is string => !!id);
    if (variantIds.length) {
      const found = await this.variants.find({
        where: { id: In(variantIds), business_id: ctx.businessId },
      });
      for (const item of items.filter((i) => i.variantId)) {
        const variant = found.find((v) => v.id === item.variantId);
        if (!variant || variant.product_id !== item.productId) {
          throw notFound('variantNotFound', 'Variant not found', {
            variantId: item.variantId,
          });
        }
      }
    }

    for (const item of items) {
      const variantId = item.variantId ?? null;
      await this.prices.query(
        `DELETE FROM branch_price_overrides
         WHERE branch_id = $1 AND product_id = $2
           AND variant_id IS NOT DISTINCT FROM $3`,
        [branchId, item.productId, variantId],
      );
      if (item.price !== null && item.price !== undefined) {
        const cents = toCents(item.price);
        assertPrices(cents, 0);
        await this.prices.insert({
          business_id: ctx.businessId,
          branch_id: branchId,
          product_id: item.productId,
          variant_id: variantId,
          price: fromCents(cents),
        });
      }
    }
  }
}
