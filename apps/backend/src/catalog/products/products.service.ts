import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../../common/audit/audit.service';
import type { Paginated } from '../../common/dtos/pagination.dto';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/errors/app-error';
import { fromCents, toCents } from '../../common/money/money';
import {
  activeBranch,
  assertPermission,
  can,
  type TenantContext,
} from '../../common/tenancy/tenant-context';
import { cleanText, normalizeName, slugify } from '../../common/text/text';
import { FilesService } from '../../files/files.service';
import { StockService } from '../../inventory/stock.service';
import { CategoriesService } from '../categories/categories.service';
import { ProductCode, ProductCodeKind } from '../entities/product-code.entity';
import { ProductImage } from '../entities/product-image.entity';
import { ProductOptionValue } from '../entities/product-option-value.entity';
import { ProductOption } from '../entities/product-option.entity';
import { ProductVariantValue } from '../entities/product-variant-value.entity';
import { ProductVariant } from '../entities/product-variant.entity';
import { Product } from '../entities/product.entity';
import {
  CreateProductDto,
  ListProductsQuery,
  PatchProductDto,
  ProductInputDto,
} from './dtos/product.dtos';
import { ProductDto, ProductReader } from './product-reader.service';
import {
  assertCodeFormat,
  assertNoRepeatedCodes,
  assertPrices,
  CleanOption,
  combinations,
  DEFAULT_VARIANT_KEY,
  escapeLike,
  MAX_PRODUCT_IMAGES,
  normalizeCode,
  validOptions,
  validProductName,
  valuesFor,
  variantKey,
  variantLabel,
} from './product-rules';
import { nextSku, skuPrefix } from './sku';

/** Variante deseada después de validar el request. */
interface PlannedVariant {
  key: string;
  label: string;
  values: string[];
  isDefault: boolean;
  priceCents: number | null;
  costCents: number;
  sku: string | null;
  barcode: string | null;
  imageFileId: string | null;
  isActive: boolean;
  stock: number;
}

interface PlannedProduct {
  name: string;
  description: string;
  categoryId: string;
  priceCents: number;
  costCents: number;
  showOnline: boolean;
  sku: string | null;
  barcode: string | null;
  options: CleanOption[];
  variants: PlannedVariant[];
}

export interface ProductCodeMatchDto {
  product: ProductDto;
  /** null si el código es del producto (o de su variante por defecto). */
  variantId: string | null;
}

@Injectable()
export class ProductsService {
  constructor(
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductOption)
    private readonly options: Repository<ProductOption>,
    @InjectRepository(ProductOptionValue)
    private readonly optionValues: Repository<ProductOptionValue>,
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
    @InjectRepository(ProductVariantValue)
    private readonly variantValues: Repository<ProductVariantValue>,
    @InjectRepository(ProductCode)
    private readonly codes: Repository<ProductCode>,
    @InjectRepository(ProductImage)
    private readonly images: Repository<ProductImage>,
    private readonly categories: CategoriesService,
    private readonly reader: ProductReader,
    private readonly stock: StockService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  // ---------- lectura ----------

  async get(ctx: TenantContext, id: string): Promise<ProductDto> {
    await this.findOwned(ctx, id);
    const [dto] = await this.reader.read(ctx, [id], {
      branchId: ctx.branchId ?? null,
      withStockByBranch: can(ctx, 'stock.view_all_branches'),
    });
    return dto;
  }

  /**
   * Lista paginada, más nuevos primero, con stock y precio de la sucursal
   * activa. Busca como la app: nombre y valores de variantes, categoría y,
   * desde 3 caracteres, códigos.
   */
  async list(
    ctx: TenantContext,
    query: ListProductsQuery,
    sort: 'newest' | 'stock' = 'newest',
  ): Promise<Paginated<ProductDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const branchId = activeBranch(ctx);
    const threshold = await this.reader.lowStockThreshold(ctx.businessId);

    const params: unknown[] = [ctx.businessId, branchId];
    const where = ['p.business_id = $1', 'p.deleted_at IS NULL'];
    if (!query.includeArchived) where.push('p.is_active');
    if (query.showOnline !== undefined) {
      params.push(query.showOnline);
      where.push(`p.show_online = $${params.length}`);
    }
    if (query.categoryId) {
      params.push(query.categoryId);
      where.push(`p.category_id = $${params.length}`);
    }
    const q = query.q ? normalizeName(query.q) : '';
    if (q) {
      params.push(`%${escapeLike(q)}%`);
      const text = `$${params.length}`;
      const conditions = [
        `p.search_text LIKE ${text}`,
        `c.name_normalized LIKE ${text}`,
      ];
      const code = normalizeCode(query.q);
      if (code && code.length >= 3) {
        params.push(`%${escapeLike(code)}%`);
        conditions.push(
          `EXISTS (SELECT 1 FROM product_codes pc WHERE pc.product_id = p.id AND pc.code LIKE $${params.length})`,
        );
      }
      where.push(`(${conditions.join(' OR ')})`);
    }
    if (query.stockLevel?.length) {
      params.push(threshold);
      const t = `$${params.length}`;
      // Bajo: el total en el umbral del negocio o alguna variante en su
      // mínimo propio (INV-R10).
      const levels = query.stockLevel.map((level) =>
        level === 'outOfStock'
          ? 's.qty <= 0'
          : level === 'low'
            ? `(s.qty > 0 AND (s.qty <= ${t} OR s.below_min))`
            : `(s.qty > ${t} AND NOT s.below_min)`,
      );
      where.push(`(${levels.join(' OR ')})`);
    }

    params.push(limit, (page - 1) * limit);
    const order =
      sort === 'stock'
        ? 's.qty ASC, p.name ASC'
        : 'p.created_at DESC, p.id DESC';
    const rows: Array<{ id: string; total: string }> =
      await this.products.query(
        `SELECT p.id, COUNT(*) OVER () AS total
         FROM products p
         JOIN categories c ON c.id = p.category_id
         CROSS JOIN LATERAL (
           SELECT COALESCE(SUM(bs.quantity), 0) AS qty,
                  COALESCE(bool_or(bs.min_stock IS NOT NULL
                    AND bs.quantity <= bs.min_stock), false) AS below_min
           FROM branch_stock bs
           JOIN product_variants v ON v.id = bs.variant_id AND v.deleted_at IS NULL
           WHERE bs.branch_id = $2 AND bs.product_id = p.id
         ) s
         WHERE ${where.join(' AND ')}
         ORDER BY ${order}
         LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params,
      );

    const items = await this.reader.read(
      ctx,
      rows.map((r) => r.id),
      { branchId },
    );
    return { items, total: Number(rows[0]?.total ?? 0), page, limit };
  }

  /** Productos con stock bajo o agotado en la sucursal, más urgentes primero. */
  lowStock(ctx: TenantContext, page = 1, limit = 50) {
    return this.list(
      ctx,
      { page, limit, stockLevel: ['outOfStock', 'low'] },
      'stock',
    );
  }

  /** Búsqueda exacta por SKU o código de barras (escáner). */
  async lookup(
    ctx: TenantContext,
    rawCode: string,
  ): Promise<ProductCodeMatchDto> {
    const code = normalizeCode(rawCode);
    const match = code
      ? await this.codes.findOne({
          where: { business_id: ctx.businessId, code },
          relations: { variant: true },
        })
      : null;
    if (!match) {
      throw notFound('productCodeNotFound', 'No product has this code', {
        code: rawCode,
      });
    }
    const product = await this.get(ctx, match.product_id);
    const variantId =
      match.variant && !match.variant.is_default ? match.variant.id : null;
    return { product, variantId };
  }

  async suggestSku(ctx: TenantContext, categoryId: string) {
    const category = await this.categories.findOwned(ctx, categoryId);
    const prefix = skuPrefix(category.name);
    const rows: Array<{ code: string }> = await this.codes.query(
      `SELECT code FROM product_codes
       WHERE business_id = $1 AND kind = 'sku' AND code LIKE $2`,
      [ctx.businessId, `${prefix}-%`],
    );
    return {
      sku: nextSku(
        prefix,
        rows.map((r) => r.code),
      ),
    };
  }

  // ---------- escritura ----------

  /**
   * Producto completo con opciones, variantes, códigos, fotos ya subidas y
   * stock inicial en la sucursal activa (movimientos `initial`, PRO-R10).
   */
  @Transactional()
  async create(ctx: TenantContext, dto: CreateProductDto): Promise<ProductDto> {
    const plan = await this.plan(ctx, dto, { allowStock: true });
    const productId = dto.id ?? randomUUID();
    if (
      await this.products.exist({ where: { id: productId }, withDeleted: true })
    ) {
      throw conflict('conflict', 'Product id already exists');
    }
    await this.assertCodesFree(ctx, plan, productId);

    await this.products.insert({
      id: productId,
      business_id: ctx.businessId,
      category_id: plan.categoryId,
      name: plan.name,
      slug: await this.uniqueSlug(ctx.businessId, plan.name),
      description: plan.description,
      base_price: fromCents(plan.priceCents),
      default_cost: fromCents(plan.costCents),
      has_variants: plan.options.length > 0,
      show_online: plan.showOnline,
      search_text: this.searchText(plan),
      created_by: ctx.userId,
    });

    const imageIdByFile = await this.attachImages(
      ctx,
      productId,
      dto.imageFileIds ?? [],
    );
    const optionIds = await this.writeOptions(productId, plan.options);
    const variantIdByKey = new Map<string, string>();
    for (const [position, planned] of plan.variants.entries()) {
      const id = await this.insertVariant(
        ctx,
        productId,
        planned,
        position,
        imageIdByFile,
      );
      variantIdByKey.set(planned.key, id);
    }
    await this.writeVariantValues(
      plan.options,
      optionIds,
      variantIdByKey,
      plan.variants,
    );
    await this.writeCodes(ctx, productId, plan, variantIdByKey);

    const withStock = plan.variants.filter((v) => v.stock > 0);
    if (withStock.length) {
      await this.stock.apply({
        businessId: ctx.businessId,
        branchId: activeBranch(ctx),
        userId: ctx.userId,
        sourceType: 'product',
        sourceId: productId,
        lines: withStock.map((v) => ({
          variantId: variantIdByKey.get(v.key)!,
          delta: v.stock,
          type: 'initial',
        })),
      });
    }
    return this.get(ctx, productId);
  }

  /**
   * Reemplaza datos, opciones, variantes y códigos (no fotos ni stock).
   * Las variantes se emparejan por clave: las que siguen conservan su id y
   * stock; las nuevas empiezan en 0; las quitadas dejan su stock en 0 con
   * `variant_removed` (PRO-R5, PRO-R6).
   */
  @Transactional()
  async replace(
    ctx: TenantContext,
    id: string,
    dto: ProductInputDto,
  ): Promise<ProductDto> {
    const product = await this.findOwned(ctx, id);
    const plan = await this.plan(ctx, dto, {
      allowStock: false,
      currentCategoryId: product.category_id,
    });
    await this.assertCodesFree(ctx, plan, id);

    const existing = await this.variants.find({ where: { product_id: id } });
    const existingByKey = new Map(existing.map((v) => [v.key, v]));
    const plannedKeys = new Set(plan.variants.map((v) => v.key));
    if (
      dto.defaultStockTo &&
      (!plannedKeys.has(dto.defaultStockTo) ||
        !existingByKey.get(DEFAULT_VARIANT_KEY))
    ) {
      throw unprocessable(
        'incompleteVariantOptions',
        'defaultStockTo must be a new variant key',
      );
    }

    await this.auditPriceChanges(ctx, product, plan);
    await this.products.update(id, {
      category_id: plan.categoryId,
      name: plan.name,
      description: plan.description,
      base_price: fromCents(plan.priceCents),
      default_cost: fromCents(plan.costCents),
      has_variants: plan.options.length > 0,
      show_online: plan.showOnline,
      search_text: this.searchText(plan),
    });

    // Fotos actuales del producto (las variantes solo pueden apuntar a ellas).
    const productImages = await this.images.find({ where: { product_id: id } });
    const imageIdByFile = new Map(productImages.map((i) => [i.file_id, i.id]));

    // Opciones: se recrean (sus valores y los de las variantes en cascada).
    await this.options.delete({ product_id: id });
    const optionIds = await this.writeOptions(id, plan.options);

    // Códigos: se recrean al final; se borran antes para liberar los de
    // variantes quitadas.
    await this.codes.delete({ product_id: id });

    const variantIdByKey = new Map<string, string>();
    for (const [position, planned] of plan.variants.entries()) {
      const current = existingByKey.get(planned.key);
      if (current) {
        await this.variants.update(current.id, {
          label: planned.label,
          is_default: planned.isDefault,
          price:
            planned.priceCents === null ? null : fromCents(planned.priceCents),
          cost: fromCents(planned.costCents),
          image_id: this.imageRef(planned.imageFileId, imageIdByFile),
          position,
          is_active: planned.isActive,
        });
        variantIdByKey.set(planned.key, current.id);
      } else {
        variantIdByKey.set(
          planned.key,
          await this.insertVariant(ctx, id, planned, position, imageIdByFile),
        );
      }
    }
    await this.writeVariantValues(
      plan.options,
      optionIds,
      variantIdByKey,
      plan.variants,
    );

    // Simple → con variantes: mover el stock de la por defecto si se pidió.
    const removed = existing.filter((v) => !plannedKeys.has(v.key));
    for (const variant of removed) {
      if (variant.is_default && dto.defaultStockTo) {
        await this.moveStock(
          ctx,
          id,
          variant.id,
          variantIdByKey.get(dto.defaultStockTo)!,
        );
      }
      await this.stock.removeVariant({
        businessId: ctx.businessId,
        variantId: variant.id,
        productId: id,
        userId: ctx.userId,
      });
      await this.variants.softDelete(variant.id);
    }

    await this.writeCodes(ctx, id, plan, variantIdByKey);
    return this.get(ctx, id);
  }

  /** Archivar (`product.archive`), visibilidad en línea y categoría. */
  @Transactional()
  async patch(
    ctx: TenantContext,
    id: string,
    dto: PatchProductDto,
  ): Promise<ProductDto> {
    const product = await this.findOwned(ctx, id);
    const patch: Partial<Product> = {};
    if (dto.isActive !== undefined && dto.isActive !== product.is_active) {
      assertPermission(ctx, 'product.archive');
      patch.is_active = dto.isActive;
      await this.audit.log({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: dto.isActive ? 'product.restored' : 'product.archived',
        entity: 'product',
        entityId: id,
      });
    }
    if (dto.showOnline !== undefined || dto.categoryId !== undefined) {
      assertPermission(ctx, 'product.update');
    }
    if (dto.showOnline !== undefined) patch.show_online = dto.showOnline;
    if (
      dto.categoryId !== undefined &&
      dto.categoryId !== product.category_id
    ) {
      patch.category_id = (
        await this.categories.findAssignable(ctx, dto.categoryId)
      ).id;
    }
    if (Object.keys(patch).length) await this.products.update(id, patch);
    return this.get(ctx, id);
  }

  async findOwned(ctx: TenantContext, id: string): Promise<Product> {
    const product = await this.products.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!product) {
      throw notFound('productNotFound', 'Product not found', { productId: id });
    }
    return product;
  }

  /** Variante por defecto de un producto simple, o la indicada. */
  async resolveVariant(
    ctx: TenantContext,
    productId: string,
    variantId?: string | null,
  ): Promise<ProductVariant> {
    const variant = await this.variants.findOne({
      where: variantId
        ? { id: variantId, product_id: productId, business_id: ctx.businessId }
        : {
            product_id: productId,
            business_id: ctx.businessId,
            is_default: true,
          },
    });
    if (!variant) {
      throw notFound(
        variantId ? 'variantNotFound' : 'productNotFound',
        variantId ? 'Variant not found' : 'Product not found',
        { productId, variantId: variantId ?? null },
      );
    }
    return variant;
  }

  // ---------- internos ----------

  /** Valida el request y arma la lista final de variantes. */
  private async plan(
    ctx: TenantContext,
    dto: ProductInputDto & { stock?: number },
    options: { allowStock: boolean; currentCategoryId?: string },
  ): Promise<PlannedProduct> {
    const name = validProductName(dto.name);
    const priceCents = toCents(dto.salePrice);
    const costCents = toCents(dto.costPrice ?? 0);
    assertPrices(priceCents, costCents);
    const categoryId =
      dto.categoryId === options.currentCategoryId
        ? dto.categoryId
        : (await this.categories.findAssignable(ctx, dto.categoryId)).id;

    const cleanOptions = validOptions(
      (dto.options ?? []).map((o) => ({ name: o.name, values: o.values })),
    );
    const productSku = this.code('sku', dto.sku);
    const productBarcode = this.code('barcode', dto.barcode);

    let variants: PlannedVariant[];
    if (!cleanOptions.length) {
      if (dto.variants?.length) {
        throw unprocessable(
          'incompleteVariantOptions',
          'Variants need options',
        );
      }
      variants = [
        {
          key: DEFAULT_VARIANT_KEY,
          label: '',
          values: [],
          isDefault: true,
          priceCents: null,
          costCents,
          sku: null,
          barcode: null,
          imageFileId: null,
          isActive: true,
          stock: options.allowStock ? (dto.stock ?? 0) : 0,
        },
      ];
    } else {
      const inputs = new Map<
        string,
        NonNullable<ProductInputDto['variants']>[number]
      >();
      for (const input of dto.variants ?? []) {
        const key = variantKey(valuesFor(cleanOptions, input.optionValues));
        if (inputs.has(key)) {
          throw unprocessable(
            'incompleteVariantOptions',
            'Variant sent twice',
            { key },
          );
        }
        inputs.set(key, input);
      }
      variants = combinations(cleanOptions).map((values) => {
        const key = variantKey(values);
        const input = inputs.get(key);
        const variantPrice =
          input?.price === null || input?.price === undefined
            ? null
            : toCents(input.price);
        const variantCost =
          input?.costPrice === undefined ? costCents : toCents(input.costPrice);
        assertPrices(variantPrice ?? priceCents, variantCost);
        return {
          key,
          label: variantLabel(values),
          values,
          isDefault: false,
          priceCents: variantPrice,
          costCents: variantCost,
          sku: this.code('sku', input?.sku),
          barcode: this.code('barcode', input?.barcode),
          imageFileId: input?.imageFileId ?? null,
          isActive: input?.isActive ?? true,
          stock: options.allowStock ? (input?.stock ?? 0) : 0,
        };
      });
    }

    assertNoRepeatedCodes(
      [
        productSku,
        productBarcode,
        ...variants.flatMap((v) => [v.sku, v.barcode]),
      ].filter((code): code is string => !!code),
    );

    return {
      name,
      description: cleanText(dto.description ?? '').slice(0, 2000),
      categoryId,
      priceCents,
      costCents,
      showOnline: dto.showOnline ?? true,
      sku: productSku,
      barcode: productBarcode,
      options: cleanOptions,
      variants,
    };
  }

  private code(kind: ProductCodeKind, raw: string | null | undefined) {
    const code = normalizeCode(raw);
    if (code) assertCodeFormat(kind, code);
    return code;
  }

  /** Códigos usados por otro producto → `productCodeTaken` con su nombre. */
  private async assertCodesFree(
    ctx: TenantContext,
    plan: PlannedProduct,
    productId: string,
  ): Promise<void> {
    const codes = [
      plan.sku,
      plan.barcode,
      ...plan.variants.flatMap((v) => [v.sku, v.barcode]),
    ].filter((code): code is string => !!code);
    if (!codes.length) return;
    const [taken]: Array<{ code: string; name: string }> =
      await this.codes.query(
        `SELECT pc.code, p.name FROM product_codes pc
         JOIN products p ON p.id = pc.product_id
         WHERE pc.business_id = $1 AND pc.code = ANY($2) AND pc.product_id <> $3
         LIMIT 1`,
        [ctx.businessId, codes, productId],
      );
    if (taken) {
      throw conflict('productCodeTaken', 'Code already in use', {
        code: taken.code,
        productName: taken.name,
      });
    }
  }

  private async uniqueSlug(businessId: string, name: string): Promise<string> {
    const base = slugify(name);
    const rows: Array<{ slug: string }> = await this.products.query(
      `SELECT slug FROM products WHERE business_id = $1 AND (slug = $2 OR slug LIKE $3)`,
      [businessId, base, `${escapeLike(base)}-%`],
    );
    const used = new Set(rows.map((r) => r.slug));
    if (!used.has(base)) return base;
    for (let n = 2; ; n++) {
      const candidate = `${base}-${n}`;
      if (!used.has(candidate)) return candidate;
    }
  }

  private searchText(plan: PlannedProduct): string {
    return normalizeName(
      [plan.name, ...plan.variants.map((v) => v.values.join(' '))].join(' '),
    );
  }

  private async writeOptions(
    productId: string,
    options: CleanOption[],
  ): Promise<Map<string, { id: string; valueIds: Map<string, string> }>> {
    const result = new Map<
      string,
      { id: string; valueIds: Map<string, string> }
    >();
    for (const [position, option] of options.entries()) {
      const saved = await this.options.save(
        this.options.create({
          product_id: productId,
          name: option.name,
          position,
        }),
      );
      const valueIds = new Map<string, string>();
      for (const [valuePosition, value] of option.values.entries()) {
        const row = await this.optionValues.save(
          this.optionValues.create({
            option_id: saved.id,
            value,
            position: valuePosition,
          }),
        );
        valueIds.set(value, row.id);
      }
      result.set(option.name, { id: saved.id, valueIds });
    }
    return result;
  }

  private async insertVariant(
    ctx: TenantContext,
    productId: string,
    planned: PlannedVariant,
    position: number,
    imageIdByFile: Map<string, string>,
  ): Promise<string> {
    const saved = await this.variants.save(
      this.variants.create({
        business_id: ctx.businessId,
        product_id: productId,
        key: planned.key,
        label: planned.label,
        is_default: planned.isDefault,
        price:
          planned.priceCents === null ? null : fromCents(planned.priceCents),
        cost: fromCents(planned.costCents),
        image_id: this.imageRef(planned.imageFileId, imageIdByFile),
        position,
        is_active: planned.isActive,
      }),
    );
    return saved.id;
  }

  private imageRef(
    fileId: string | null,
    imageIdByFile: Map<string, string>,
  ): string | null {
    if (!fileId) return null;
    const imageId = imageIdByFile.get(fileId);
    if (!imageId) {
      throw unprocessable(
        'validationFailed',
        'Variant image must be one of the product photos',
        { imageFileId: fileId },
      );
    }
    return imageId;
  }

  private async writeVariantValues(
    options: CleanOption[],
    optionIds: Map<string, { id: string; valueIds: Map<string, string> }>,
    variantIdByKey: Map<string, string>,
    variants: PlannedVariant[],
  ): Promise<void> {
    const rows = variants
      .filter((v) => !v.isDefault)
      .flatMap((v) =>
        v.values.map((value, index) => {
          const option = optionIds.get(options[index].name)!;
          return {
            variant_id: variantIdByKey.get(v.key)!,
            option_id: option.id,
            option_value_id: option.valueIds.get(value)!,
          };
        }),
      );
    if (rows.length) await this.variantValues.insert(rows);
  }

  private async writeCodes(
    ctx: TenantContext,
    productId: string,
    plan: PlannedProduct,
    variantIdByKey: Map<string, string>,
  ): Promise<void> {
    const rows: Array<Partial<ProductCode>> = [];
    const add = (
      code: string | null,
      kind: ProductCodeKind,
      variantId: string | null,
    ) => {
      if (code) {
        rows.push({
          business_id: ctx.businessId,
          code,
          kind,
          product_id: productId,
          variant_id: variantId,
        });
      }
    };
    add(plan.sku, 'sku', null);
    add(plan.barcode, 'barcode', null);
    for (const variant of plan.variants.filter((v) => !v.isDefault)) {
      const variantId = variantIdByKey.get(variant.key)!;
      add(variant.sku, 'sku', variantId);
      add(variant.barcode, 'barcode', variantId);
    }
    if (rows.length) await this.codes.insert(rows);
  }

  /** Asocia fotos subidas con `POST /products/images` (PRO-R11). */
  async attachImages(
    ctx: TenantContext,
    productId: string,
    fileIds: string[],
  ): Promise<Map<string, string>> {
    const current = await this.images.count({
      where: { product_id: productId },
    });
    if (current + fileIds.length > MAX_PRODUCT_IMAGES) {
      throw unprocessable(
        'tooManyImages',
        `At most ${MAX_PRODUCT_IMAGES} photos`,
      );
    }
    const result = new Map<string, string>();
    for (const [index, fileId] of [...new Set(fileIds)].entries()) {
      const file = await this.files.findAttachable(fileId, {
        userId: ctx.userId,
        businessId: ctx.businessId,
      });
      if (file.purpose !== 'product_image') {
        throw unprocessable('unsupportedFileType', 'Not a product photo', {
          fileId,
        });
      }
      await this.files.assignToBusiness(fileId, ctx.businessId);
      const image = await this.images.save(
        this.images.create({
          product_id: productId,
          file_id: fileId,
          position: current + index,
        }),
      );
      result.set(fileId, image.id);
    }
    return result;
  }

  /** Mueve el stock de una variante a otra en cada sucursal (PRO-R6). */
  private async moveStock(
    ctx: TenantContext,
    productId: string,
    fromVariantId: string,
    toVariantId: string,
  ): Promise<void> {
    const rows: Array<{ branch_id: string; quantity: number }> =
      await this.variants.query(
        `SELECT branch_id, quantity FROM branch_stock
         WHERE variant_id = $1 AND quantity > 0 ORDER BY branch_id`,
        [fromVariantId],
      );
    for (const row of rows) {
      await this.stock.apply({
        businessId: ctx.businessId,
        branchId: row.branch_id,
        userId: ctx.userId,
        sourceType: 'product',
        sourceId: productId,
        lines: [
          {
            variantId: fromVariantId,
            delta: -row.quantity,
            type: 'adjustment',
            reason: 'variant_removed',
            note: 'Stock movido a la variante nueva',
          },
          {
            variantId: toVariantId,
            delta: row.quantity,
            type: 'adjustment',
            reason: 'other',
            note: 'Stock de la variante por defecto',
          },
        ],
      });
    }
  }

  private async auditPriceChanges(
    ctx: TenantContext,
    product: Product,
    plan: PlannedProduct,
  ): Promise<void> {
    const changes: Array<[string, string, string]> = [];
    if (toCents(product.base_price) !== plan.priceCents) {
      changes.push([
        'product.price_changed',
        product.base_price,
        fromCents(plan.priceCents),
      ]);
    }
    if (toCents(product.default_cost) !== plan.costCents) {
      changes.push([
        'product.cost_changed',
        product.default_cost,
        fromCents(plan.costCents),
      ]);
    }
    for (const [action, from, to] of changes) {
      await this.audit.log({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action,
        entity: 'product',
        entityId: product.id,
        data: { from, to },
      });
    }
  }

  /** Productos del negocio por id (valida pertenencia). */
  async findManyOwned(ctx: TenantContext, ids: string[]): Promise<Product[]> {
    const rows = await this.products.find({
      where: { id: In(ids), business_id: ctx.businessId },
    });
    const missing = ids.find((id) => !rows.some((r) => r.id === id));
    if (missing) {
      throw notFound('productNotFound', 'Product not found', {
        productId: missing,
      });
    }
    return rows;
  }
}
