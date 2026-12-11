import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { centsToNumber, toCents } from '../../common/money/money';
import { can, type TenantContext } from '../../common/tenancy/tenant-context';
import { FilesService } from '../../files/files.service';
import { toCategoryRef } from '../categories/categories.service';
import { Category } from '../entities/category.entity';
import { ProductCode } from '../entities/product-code.entity';
import { ProductImage } from '../entities/product-image.entity';
import { ProductOption } from '../entities/product-option.entity';
import { ProductVariant } from '../entities/product-variant.entity';
import { Product } from '../entities/product.entity';
import type { StockLevel } from './dtos/product.dtos';
import { PricingService } from './pricing.service';

export interface ProductImageDto {
  id: string;
  fileId: string;
  url: string;
  thumbUrl: string | null;
}

export interface ProductVariantDto {
  id: string;
  key: string;
  label: string;
  optionValues: Record<string, string>;
  /** Precio vigente en la sucursal. */
  price: number;
  /** Precio propio de la variante (null = el del producto). */
  variantPrice: number | null;
  costPrice?: number;
  stock: number;
  /** Mínimo propio en la sucursal activa (null = el umbral del negocio). */
  minStock: number | null;
  imageId: string | null;
  sku: string | null;
  barcode: string | null;
  isActive: boolean;
}

export interface ProductDto {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  category: ReturnType<typeof toCategoryRef>;
  /** Precio vigente del producto en la sucursal. */
  salePrice: number;
  /** Precio base (sin precio de sucursal). */
  basePrice: number;
  costPrice?: number;
  hasVariants: boolean;
  isActive: boolean;
  showOnline: boolean;
  sku: string | null;
  barcode: string | null;
  images: ProductImageDto[];
  options: Array<{ name: string; values: string[] }>;
  /** Vacío en productos simples (la variante por defecto se oculta). */
  variants: ProductVariantDto[];
  /** Stock total en la sucursal activa. */
  stock: number;
  /** Mínimo del producto simple en la sucursal (null en los con variantes). */
  minStock: number | null;
  stockLevel: StockLevel;
  stockByBranch?: Array<{
    branchId: string;
    branchName: string;
    stock: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface ReadOptions {
  branchId: string | null;
  withStockByBranch?: boolean;
}

/**
 * Agotado, bajo (total en el umbral del negocio o alguna variante en su
 * mínimo propio, INV-R10) o sano.
 */
export function stockLevelOf(
  stock: number,
  threshold: number,
  belowOwnMinimum = false,
): StockLevel {
  if (stock <= 0) return 'outOfStock';
  return stock <= threshold || belowOwnMinimum ? 'low' : 'healthy';
}

/** Arma los DTOs de productos con pocas consultas (sin N+1). */
@Injectable()
export class ProductReader {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductOption)
    private readonly options: Repository<ProductOption>,
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
    @InjectRepository(ProductCode)
    private readonly codes: Repository<ProductCode>,
    @InjectRepository(ProductImage)
    private readonly images: Repository<ProductImage>,
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
    private readonly pricing: PricingService,
    private readonly files: FilesService,
  ) {}

  async lowStockThreshold(businessId: string): Promise<number> {
    const [row]: Array<{ low_stock_threshold: number }> =
      await this.products.query(
        `SELECT low_stock_threshold FROM business_settings WHERE business_id = $1`,
        [businessId],
      );
    return row?.low_stock_threshold ?? 5;
  }

  async read(
    ctx: TenantContext,
    ids: string[],
    options: ReadOptions,
  ): Promise<ProductDto[]> {
    if (!ids.length) return [];
    const products = await this.products.find({
      where: { id: In(ids), business_id: ctx.businessId },
      withDeleted: false,
    });
    const productIds = products.map((p) => p.id);
    // Secuencial a propósito: dentro de una transacción todas las consultas
    // van por la misma conexión.
    const categories = await this.categories.find({
      where: { id: In([...new Set(products.map((p) => p.category_id))]) },
    });
    const optionRows = await this.options.find({
      where: { product_id: In(productIds) },
      relations: { values: true },
      order: { position: 'ASC' },
    });
    const variantRows = await this.variants.find({
      where: { product_id: In(productIds) },
      relations: { values: true },
      order: { position: 'ASC' },
    });
    const codeRows = await this.codes.find({
      where: { product_id: In(productIds) },
    });
    const imageRows = await this.images.find({
      where: { product_id: In(productIds) },
      order: { position: 'ASC' },
    });

    const variantIds = variantRows.map((v) => v.id);
    const prices = await this.pricing.resolveMany(options.branchId, variantIds);
    const branchProductPrices = await this.pricing.branchProductPrices(
      options.branchId,
      productIds,
    );
    const stock = await this.stockIn(options.branchId, variantIds);
    const files = await this.files.findByIds(imageRows.map((i) => i.file_id));
    const threshold = await this.lowStockThreshold(ctx.businessId);
    const byBranch = options.withStockByBranch
      ? await this.stockByBranch(ctx.businessId, productIds)
      : null;

    const viewCost = can(ctx, 'product.view_cost');
    const categoryById = new Map(categories.map((c) => [c.id, c]));
    const valueById = new Map(
      optionRows.flatMap((o) => o.values.map((v) => [v.id, v.value])),
    );

    const dtos = products.map((product): ProductDto => {
      const productOptions = optionRows
        .filter((o) => o.product_id === product.id)
        .map((o) => ({
          id: o.id,
          name: o.name,
          values: [...o.values]
            .sort((a, b) => a.position - b.position)
            .map((v) => v.value),
        }));
      const productVariants = variantRows.filter(
        (v) => v.product_id === product.id,
      );
      const productCodes = codeRows.filter((c) => c.product_id === product.id);
      const codeOf = (kind: 'sku' | 'barcode', variantId: string | null) =>
        productCodes.find((c) => c.kind === kind && c.variant_id === variantId)
          ?.code ?? null;
      const defaultVariant = productVariants.find((v) => v.is_default);

      const variants = product.has_variants
        ? productVariants
            .filter((v) => !v.is_default)
            .map((v): ProductVariantDto => {
              const optionValues = Object.fromEntries(
                productOptions.flatMap((o) => {
                  const value = v.values.find((vv) => vv.option_id === o.id);
                  return value
                    ? [[o.name, valueById.get(value.option_value_id) ?? '']]
                    : [];
                }),
              );
              return {
                id: v.id,
                key: v.key,
                label: v.label,
                optionValues,
                price: centsToNumber(
                  prices.get(v.id) ?? toCents(product.base_price),
                ),
                variantPrice:
                  v.price === null ? null : centsToNumber(toCents(v.price)),
                ...(viewCost && { costPrice: centsToNumber(toCents(v.cost)) }),
                stock: stock.get(v.id)?.quantity ?? 0,
                minStock: stock.get(v.id)?.minStock ?? null,
                imageId: v.image_id,
                sku: codeOf('sku', v.id),
                barcode: codeOf('barcode', v.id),
                isActive: v.is_active,
              };
            })
        : [];

      const total = productVariants.reduce(
        (sum, v) => sum + (stock.get(v.id)?.quantity ?? 0),
        0,
      );
      const belowOwnMinimum = productVariants.some((v) => {
        const row = stock.get(v.id);
        return (
          row !== undefined &&
          row.minStock !== null &&
          row.quantity <= row.minStock
        );
      });
      const salePriceCents = defaultVariant
        ? (prices.get(defaultVariant.id) ?? toCents(product.base_price))
        : (branchProductPrices.get(product.id) ?? toCents(product.base_price));
      const costCents = defaultVariant
        ? toCents(defaultVariant.cost)
        : toCents(product.default_cost);
      const category = categoryById.get(product.category_id)!;

      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        description: product.description,
        categoryId: product.category_id,
        category: toCategoryRef(category),
        salePrice: centsToNumber(salePriceCents),
        basePrice: centsToNumber(toCents(product.base_price)),
        ...(viewCost && { costPrice: centsToNumber(costCents) }),
        hasVariants: product.has_variants,
        isActive: product.is_active,
        showOnline: product.show_online,
        sku: codeOf('sku', null),
        barcode: codeOf('barcode', null),
        images: imageRows
          .filter((i) => i.product_id === product.id)
          .map((image) => {
            const file = files.get(image.file_id);
            return {
              id: image.id,
              fileId: image.file_id,
              url: file ? this.files.url(file) : '',
              thumbUrl: file ? this.files.thumbUrl(file) : null,
            };
          }),
        options: productOptions.map(({ name, values }) => ({ name, values })),
        variants,
        stock: total,
        minStock: product.has_variants
          ? null
          : ((defaultVariant && stock.get(defaultVariant.id)?.minStock) ??
            null),
        stockLevel: stockLevelOf(total, threshold, belowOwnMinimum),
        ...(byBranch && { stockByBranch: byBranch.get(product.id) ?? [] }),
        createdAt: product.created_at.toISOString(),
        updatedAt: product.updated_at.toISOString(),
      };
    });

    // Mismo orden que `ids`.
    const position = new Map(ids.map((id, index) => [id, index]));
    return dtos.sort(
      (a, b) => (position.get(a.id) ?? 0) - (position.get(b.id) ?? 0),
    );
  }

  private async stockIn(
    branchId: string | null,
    variantIds: string[],
  ): Promise<Map<string, { quantity: number; minStock: number | null }>> {
    if (!branchId || !variantIds.length) return new Map();
    const rows: Array<{
      variant_id: string;
      quantity: number;
      min_stock: number | null;
    }> = await this.products.query(
      `SELECT variant_id, quantity, min_stock FROM branch_stock
       WHERE branch_id = $1 AND variant_id = ANY($2)`,
      [branchId, variantIds],
    );
    return new Map(
      rows.map((r) => [
        r.variant_id,
        { quantity: r.quantity, minStock: r.min_stock },
      ]),
    );
  }

  /** Stock total por sucursal activa del negocio (`stock.view_all_branches`). */
  private async stockByBranch(businessId: string, productIds: string[]) {
    const rows: Array<{
      product_id: string;
      branch_id: string;
      branch_name: string;
      stock: string;
    }> = await this.products.query(
      `SELECT p.id AS product_id, b.id AS branch_id, b.name AS branch_name,
              COALESCE(SUM(bs.quantity) FILTER (WHERE v.id IS NOT NULL), 0) AS stock
       FROM products p
       JOIN branches b ON b.business_id = p.business_id AND b.is_active
       LEFT JOIN branch_stock bs ON bs.branch_id = b.id AND bs.product_id = p.id
       LEFT JOIN product_variants v ON v.id = bs.variant_id AND v.deleted_at IS NULL
       WHERE p.business_id = $1 AND p.id = ANY($2)
       GROUP BY p.id, b.id, b.name, b.is_default
       ORDER BY b.is_default DESC, b.name`,
      [businessId, productIds],
    );
    const map = new Map<
      string,
      Array<{ branchId: string; branchName: string; stock: number }>
    >();
    for (const row of rows) {
      const list = map.get(row.product_id) ?? [];
      list.push({
        branchId: row.branch_id,
        branchName: row.branch_name,
        stock: Number(row.stock),
      });
      map.set(row.product_id, list);
    }
    return map;
  }
}
