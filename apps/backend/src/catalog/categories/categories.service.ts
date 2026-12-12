import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { notFound, unprocessable } from '../../common/errors/app-error';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { normalizeName } from '../../common/text/text';
import { Category } from '../entities/category.entity';
import { validCategoryName } from './category-rules';

export interface CategoryDto {
  id: string;
  name: string;
  sortOrder: number;
  isArchived: boolean;
  /** Productos no borrados (activos y archivados). */
  productCount: number;
}

export const toCategoryRef = (category: Category) => ({
  id: category.id,
  name: category.name,
  sortOrder: category.sort_order,
  isArchived: category.is_archived,
});

/** Categorías propias del negocio (docs/modulos/categorias.md). */
@Injectable()
export class CategoriesService {
  constructor(
    @InjectRepository(Category)
    private readonly categories: Repository<Category>,
  ) {}

  async list(
    ctx: TenantContext,
    includeArchived: boolean,
  ): Promise<CategoryDto[]> {
    const rows: Array<Category & { product_count: string }> =
      await this.categories.query(
        `SELECT c.*, (
           SELECT COUNT(*) FROM products p
           WHERE p.category_id = c.id AND p.deleted_at IS NULL
         ) AS product_count
         FROM categories c
         WHERE c.business_id = $1 AND ($2 OR NOT c.is_archived)
         ORDER BY c.sort_order, c.name`,
        [ctx.businessId, includeArchived],
      );
    return rows.map((row) => ({
      ...toCategoryRef(row),
      productCount: Number(row.product_count),
    }));
  }

  /** Va al final (CAT-R4). Nombre repetido → `categoryNameTaken` (constraint). */
  @Transactional()
  async create(ctx: TenantContext, rawName: string): Promise<CategoryDto> {
    const name = validCategoryName(rawName);
    const [{ next }]: Array<{ next: number }> = await this.categories.query(
      `SELECT COALESCE(MAX(sort_order) + 1, 0) AS next FROM categories WHERE business_id = $1`,
      [ctx.businessId],
    );
    const saved = await this.categories.save(
      this.categories.create({
        business_id: ctx.businessId,
        name,
        name_normalized: normalizeName(name),
        sort_order: next,
      }),
    );
    return { ...toCategoryRef(saved), productCount: 0 };
  }

  async update(
    ctx: TenantContext,
    id: string,
    input: { name?: string; isArchived?: boolean },
  ): Promise<CategoryDto> {
    const category = await this.findOwned(ctx, id);
    const patch: Partial<Category> = {};
    if (input.name !== undefined) {
      const name = validCategoryName(input.name);
      patch.name = name;
      patch.name_normalized = normalizeName(name);
    }
    if (input.isArchived !== undefined) {
      patch.is_archived = input.isArchived;
    }
    if (Object.keys(patch).length) {
      await this.categories.update(category.id, patch);
    }
    const [dto] = (await this.list(ctx, true)).filter((c) => c.id === id);
    return dto;
  }

  /** Recibe todos los ids no archivados en el nuevo orden (CAT-R5). */
  @Transactional()
  async reorder(ctx: TenantContext, ids: string[]): Promise<void> {
    const active = await this.categories.find({
      where: { business_id: ctx.businessId, is_archived: false },
      select: { id: true },
    });
    const expected = new Set(active.map((c) => c.id));
    const given = new Set(ids);
    const unknown = ids.find((id) => !expected.has(id));
    if (unknown) {
      throw notFound('categoryNotFound', 'Category not found', {
        categoryId: unknown,
      });
    }
    if (given.size !== ids.length || given.size !== expected.size) {
      throw unprocessable(
        'validationFailed',
        'Send every active category exactly once',
      );
    }
    await this.categories.query(
      `UPDATE categories c SET sort_order = o.position, updated_at = now()
       FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position)
       WHERE c.id = o.id AND c.business_id = $1`,
      [ctx.businessId, ids],
    );
  }

  async findOwned(ctx: TenantContext, id: string): Promise<Category> {
    const category = await this.categories.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!category) {
      throw notFound('categoryNotFound', 'Category not found', {
        categoryId: id,
      });
    }
    return category;
  }

  /** Para productos: existe, es del negocio y no está archivada (CAT-R6). */
  async findAssignable(ctx: TenantContext, id: string): Promise<Category> {
    const category = await this.categories.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!category || category.is_archived) {
      throw unprocessable('categoryRequired', 'Choose an active category', {
        categoryId: id,
      });
    }
    return category;
  }
}
