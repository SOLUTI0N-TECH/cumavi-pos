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
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { Paginated } from '../common/dtos/pagination.dto';
import {
  BusinessScoped,
  Ctx,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { CustomerDto, CustomersService } from './customers.service';
import {
  CreateCustomerDto,
  ListCustomersQuery,
  UpdateCustomerDto,
} from './dtos/customer.dtos';

/** Clientes del negocio (docs/modulos/clientes.md §7). */
@ApiTags('customers')
@Controller('customers')
@BusinessScoped()
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get()
  @RequirePermission('customer.view')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListCustomersQuery,
  ): Promise<Paginated<CustomerDto>> {
    return this.customers.list(ctx, query);
  }

  @Post()
  @RequirePermission('customer.manage')
  create(
    @Ctx() ctx: TenantContext,
    @Body() dto: CreateCustomerDto,
  ): Promise<CustomerDto> {
    return this.customers.create(ctx, dto);
  }

  @Get(':id')
  @RequirePermission('customer.view')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CustomerDto> {
    return this.customers.get(ctx, id);
  }

  @Patch(':id')
  @RequirePermission('customer.manage')
  update(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCustomerDto,
  ): Promise<CustomerDto> {
    return this.customers.update(ctx, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermission('customer.manage')
  remove(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.customers.remove(ctx, id);
  }
}
