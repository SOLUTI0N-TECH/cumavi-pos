import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Paginated } from '../common/dtos/pagination.dto';
import {
  BusinessScoped,
  Ctx,
  Public,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import {
  PublicBranchQuery,
  PublicProductsQuery,
  UpdateOnlineStoreDto,
} from './dtos/store.dtos';
import { OnlineStoreDto, OnlineStoreService } from './online-store.service';
import {
  PublicCatalogService,
  PublicProductDto,
  PublicStoreDto,
  PublicStoreSummaryDto,
} from './public-catalog.service';

/** Configuración de la tienda en línea del negocio. */
@ApiTags('online-store')
@Controller('online-store')
@BusinessScoped()
export class OnlineStoreController {
  constructor(private readonly stores: OnlineStoreService) {}

  @Get()
  @RequirePermission('store.settings')
  get(@Ctx() ctx: TenantContext): Promise<OnlineStoreDto> {
    return this.stores.get(ctx);
  }

  @Patch()
  @RequirePermission('store.settings')
  update(
    @Ctx() ctx: TenantContext,
    @Body() dto: UpdateOnlineStoreDto,
  ): Promise<OnlineStoreDto> {
    return this.stores.update(ctx, dto);
  }
}

/** Catálogo público (sin sesión, con límite por IP). */
@ApiTags('public')
@Controller('public/stores')
@Public()
@Throttle({ default: { limit: 120, ttl: 60_000 } })
export class PublicStoreController {
  constructor(private readonly catalog: PublicCatalogService) {}

  @Get()
  directory(): Promise<PublicStoreSummaryDto[]> {
    return this.catalog.directory();
  }

  @Get(':slug')
  store(@Param('slug') slug: string): Promise<PublicStoreDto> {
    return this.catalog.store(slug);
  }

  @Get(':slug/products')
  products(
    @Param('slug') slug: string,
    @Query() query: PublicProductsQuery,
  ): Promise<Paginated<PublicProductDto>> {
    return this.catalog.products(slug, query);
  }

  @Get(':slug/products/:productSlug')
  product(
    @Param('slug') slug: string,
    @Param('productSlug') productSlug: string,
    @Query() query: PublicBranchQuery,
  ): Promise<PublicProductDto> {
    return this.catalog.product(slug, productSlug, query.branchId);
  }
}
