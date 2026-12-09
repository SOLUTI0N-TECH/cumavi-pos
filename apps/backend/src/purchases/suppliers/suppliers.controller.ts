import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Paginated } from '../../common/dtos/pagination.dto';
import {
  BusinessScoped,
  Ctx,
  RequireAnyPermission,
  RequirePermission,
} from '../../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import {
  CreateSupplierDto,
  ListSuppliersQuery,
  UpdateSupplierDto,
} from './dtos/supplier.dtos';
import { SupplierDto, SuppliersService } from './suppliers.service';

/**
 * Proveedores (docs/modulos/compras.md §7). Leerlos también lo puede quien
 * registra un "Ingreso de mercadería", para elegir el proveedor.
 */
@ApiTags('suppliers')
@Controller('suppliers')
@BusinessScoped()
export class SuppliersController {
  constructor(private readonly suppliers: SuppliersService) {}

  @Get()
  @RequireAnyPermission('purchase.view', 'stock.receive')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListSuppliersQuery,
  ): Promise<Paginated<SupplierDto>> {
    return this.suppliers.list(ctx, query);
  }

  @Post()
  @RequirePermission('supplier.manage')
  create(
    @Ctx() ctx: TenantContext,
    @Body() dto: CreateSupplierDto,
  ): Promise<SupplierDto> {
    return this.suppliers.create(ctx, dto);
  }

  @Get(':id')
  @RequireAnyPermission('purchase.view', 'stock.receive')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SupplierDto> {
    return this.suppliers.get(ctx, id);
  }

  @Patch(':id')
  @RequirePermission('supplier.manage')
  update(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupplierDto,
  ): Promise<SupplierDto> {
    return this.suppliers.update(ctx, id, dto);
  }
}
