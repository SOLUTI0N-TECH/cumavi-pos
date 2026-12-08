import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import type { Paginated } from '../../common/dtos/pagination.dto';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import { FastifyMultipartInterceptor } from '../../common/interceptors/fastify-multipart.interceptor';
import {
  BranchScoped,
  BusinessScoped,
  Ctx,
  Idempotent,
  IdempotencyKey,
  RequireAnyPermission,
  RequirePermission,
} from '../../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import {
  BufferedFile,
  FileDto,
  MAX_IMAGE_BYTES,
} from '../../files/files.service';
import { BranchPricesService } from './branch-prices.service';
import {
  CreateProductDto,
  ListProductsQuery,
  LookupQuery,
  PatchProductDto,
  ProductInputDto,
  ReorderImagesDto,
  SetBranchPricesDto,
  SuggestSkuQuery,
} from './dtos/product.dtos';
import { ProductImagesService } from './product-images.service';
import { ProductDto } from './product-reader.service';
import { ProductCodeMatchDto, ProductsService } from './products.service';

type UploadRequest = FastifyRequest & { incomingFile?: BufferedFile };

/**
 * Catálogo (docs/modulos/productos.md §7). Las lecturas usan la sucursal
 * activa (`x-branch-id`) para el stock y el precio vigente.
 */
@ApiTags('products')
@Controller()
@BusinessScoped()
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly images: ProductImagesService,
    private readonly branchPrices: BranchPricesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('products')
  @BranchScoped()
  @RequirePermission('product.view')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListProductsQuery,
  ): Promise<Paginated<ProductDto>> {
    return this.products.list(ctx, query);
  }

  /** Rutas fijas antes de `products/:id`. */
  @Get('products/lookup')
  @BranchScoped()
  @RequirePermission('product.view')
  lookup(
    @Ctx() ctx: TenantContext,
    @Query() query: LookupQuery,
  ): Promise<ProductCodeMatchDto> {
    return this.products.lookup(ctx, query.code);
  }

  @Get('products/suggest-sku')
  @RequireAnyPermission('product.create', 'product.update')
  suggestSku(@Ctx() ctx: TenantContext, @Query() query: SuggestSkuQuery) {
    return this.products.suggestSku(ctx, query.categoryId);
  }

  @Get('products/low-stock')
  @BranchScoped()
  @RequirePermission('product.view')
  lowStock(@Ctx() ctx: TenantContext): Promise<Paginated<ProductDto>> {
    return this.products.lowStock(ctx);
  }

  @Post('products/images')
  @RequireAnyPermission('product.create', 'product.update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FastifyMultipartInterceptor({ fileSize: MAX_IMAGE_BYTES }))
  uploadImage(
    @Ctx() ctx: TenantContext,
    @Req() request: UploadRequest,
  ): Promise<FileDto> {
    return this.images.upload(ctx, request.incomingFile);
  }

  @Get('products/:id')
  @BranchScoped()
  @RequirePermission('product.view')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ProductDto> {
    return this.products.get(ctx, id);
  }

  /** Con stock inicial en la sucursal activa. Reintentable. */
  @Post('products')
  @BranchScoped()
  @Idempotent()
  @RequirePermission('product.create')
  create(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: CreateProductDto,
  ): Promise<ProductDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: '/v1/products',
        body: dto,
      },
      () => this.products.create(ctx, dto),
      (product) => product.id,
    );
  }

  @Put('products/:id')
  @BranchScoped()
  @RequirePermission('product.update')
  replace(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ProductInputDto,
  ): Promise<ProductDto> {
    return this.products.replace(ctx, id, dto);
  }

  /** `isActive` exige `product.archive`; el resto, `product.update`. */
  @Patch('products/:id')
  @BranchScoped()
  @RequireAnyPermission('product.update', 'product.archive')
  patch(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PatchProductDto,
  ): Promise<ProductDto> {
    return this.products.patch(ctx, id, dto);
  }

  @Post('products/:id/images')
  @BranchScoped()
  @RequirePermission('product.update')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FastifyMultipartInterceptor({ fileSize: MAX_IMAGE_BYTES }))
  addImage(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: UploadRequest,
  ): Promise<ProductDto> {
    return this.images.add(ctx, id, request.incomingFile);
  }

  @Put('products/:id/images/order')
  @BranchScoped()
  @RequirePermission('product.update')
  reorderImages(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReorderImagesDto,
  ): Promise<ProductDto> {
    return this.images.reorder(ctx, id, dto.ids);
  }

  @Delete('products/:id/images/:imageId')
  @BranchScoped()
  @RequirePermission('product.update')
  removeImage(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
  ): Promise<ProductDto> {
    return this.images.remove(ctx, id, imageId);
  }

  @Put('branches/:branchId/prices')
  @HttpCode(204)
  @RequirePermission('product.branch_price')
  setBranchPrices(
    @Ctx() ctx: TenantContext,
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: SetBranchPricesDto,
  ): Promise<void> {
    return this.branchPrices.set(ctx, branchId, dto.items);
  }
}
