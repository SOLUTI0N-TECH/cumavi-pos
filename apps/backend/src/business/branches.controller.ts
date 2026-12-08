import {
  Body,
  Controller,
  Get,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  BranchScoped,
  BusinessScoped,
  Ctx,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import {
  activeBranch,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { BranchesService } from './branches.service';
import { BranchDto, CashRegisterDto } from './business.mappers';
import { CashRegistersService } from './cash-registers.service';
import {
  CreateBranchDto,
  CreateCashRegisterDto,
  SetOpeningHoursDto,
  UpdateBranchDto,
  UpdateCashRegisterDto,
} from './dtos/branch.dtos';

@ApiTags('branches')
@Controller()
@BusinessScoped()
export class BranchesController {
  constructor(
    private readonly branches: BranchesService,
    private readonly cashRegisters: CashRegistersService,
  ) {}

  @Get('branches')
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  list(
    @Ctx() ctx: TenantContext,
    @Query('includeInactive', new ParseBoolPipe({ optional: true }))
    includeInactive?: boolean,
  ): Promise<BranchDto[]> {
    return this.branches.list(ctx, includeInactive ?? false);
  }

  @Post('branches')
  @RequirePermission('branch.manage')
  create(
    @Ctx() ctx: TenantContext,
    @Body() dto: CreateBranchDto,
  ): Promise<BranchDto> {
    return this.branches.create(ctx, dto);
  }

  /**
   * Sucursal de `x-branch-id` (la app lo llama al elegir sucursal: valida que
   * esté activa y permitida).
   */
  @Get('branches/current')
  @BranchScoped()
  current(@Ctx() ctx: TenantContext): Promise<BranchDto> {
    return this.branches.get(ctx, activeBranch(ctx));
  }

  @Get('branches/:id')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<BranchDto> {
    return this.branches.get(ctx, id);
  }

  @Patch('branches/:id')
  @RequirePermission('branch.manage')
  update(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateBranchDto,
  ): Promise<BranchDto> {
    return this.branches.update(ctx, id, dto);
  }

  @Put('branches/:id/opening-hours')
  @RequirePermission('branch.manage')
  setOpeningHours(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetOpeningHoursDto,
  ): Promise<BranchDto> {
    return this.branches.setOpeningHours(ctx, id, dto.hours);
  }

  @Get('branches/:id/cash-registers')
  listCashRegisters(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CashRegisterDto[]> {
    return this.cashRegisters.list(ctx, id);
  }

  @Post('branches/:id/cash-registers')
  @RequirePermission('cash_register.manage')
  createCashRegister(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCashRegisterDto,
  ): Promise<CashRegisterDto> {
    return this.cashRegisters.create(ctx, id, dto);
  }

  @Patch('cash-registers/:id')
  @RequirePermission('cash_register.manage')
  updateCashRegister(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCashRegisterDto,
  ): Promise<CashRegisterDto> {
    return this.cashRegisters.update(ctx, id, dto);
  }
}
