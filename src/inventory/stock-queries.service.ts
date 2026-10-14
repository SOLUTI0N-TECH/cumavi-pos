import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { BranchStock } from './entities/branch-stock.entity';

export interface VariantStockDto {
  variantId: string;
  branches: Array<{ branchId: string; branchName: string; stock: number }>;
}

/** Lecturas de stock entre sucursales (`stock.view_all_branches`). */
@Injectable()
export class StockQueriesService {
  constructor(
    @InjectRepository(BranchStock)
    private readonly stock: Repository<BranchStock>,
  ) {}

  async byBranch(
    ctx: TenantContext,
    variantIds: string[],
  ): Promise<VariantStockDto[]> {
    const rows: Array<{
      variant_id: string;
      branch_id: string;
      branch_name: string;
      quantity: number;
    }> = await this.stock.query(
      `SELECT v.id AS variant_id, b.id AS branch_id, b.name AS branch_name,
              COALESCE(bs.quantity, 0) AS quantity
       FROM product_variants v
       JOIN branches b ON b.business_id = v.business_id AND b.is_active
       LEFT JOIN branch_stock bs ON bs.variant_id = v.id AND bs.branch_id = b.id
       WHERE v.business_id = $1 AND v.id = ANY($2) AND v.deleted_at IS NULL
       ORDER BY b.is_default DESC, b.name`,
      [ctx.businessId, variantIds],
    );
    return variantIds
      .filter((id) => rows.some((row) => row.variant_id === id))
      .map((variantId) => ({
        variantId,
        branches: rows
          .filter((row) => row.variant_id === variantId)
          .map((row) => ({
            branchId: row.branch_id,
            branchName: row.branch_name,
            stock: row.quantity,
          })),
      }));
  }
}
