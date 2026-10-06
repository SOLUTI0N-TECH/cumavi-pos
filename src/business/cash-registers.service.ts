import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { forbidden, notFound, unprocessable } from '../common/errors/app-error';
import {
  assertBranch,
  can,
  canAccessBranch,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText, normalizeName } from '../common/text/text';
import { BranchesService } from './branches.service';
import { CashRegisterDto, toCashRegisterDto } from './business.mappers';
import {
  CreateCashRegisterDto,
  UpdateCashRegisterDto,
} from './dtos/branch.dtos';
import { CashRegister } from './entities/cash-register.entity';

@Injectable()
export class CashRegistersService {
  constructor(
    @InjectRepository(CashRegister)
    private readonly registers: Repository<CashRegister>,
    private readonly branches: BranchesService,
  ) {}

  async list(ctx: TenantContext, branchId: string): Promise<CashRegisterDto[]> {
    await this.branches.findOwned(ctx, branchId);
    if (!can(ctx, 'branch.manage') && !canAccessBranch(ctx, branchId)) {
      throw forbidden('branchForbidden', 'Branch not allowed', { branchId });
    }
    const registers = await this.registers.find({
      where: { business_id: ctx.businessId, branch_id: branchId },
      order: { name: 'ASC' },
    });
    return registers.map(toCashRegisterDto);
  }

  async create(
    ctx: TenantContext,
    branchId: string,
    dto: CreateCashRegisterDto,
  ): Promise<CashRegisterDto> {
    await this.branches.findOwned(ctx, branchId);
    assertBranch(ctx, branchId);
    const name = this.validName(dto.name);
    const register = await this.registers.save(
      this.registers.create({
        business_id: ctx.businessId,
        branch_id: branchId,
        name,
        name_normalized: normalizeName(name),
      }),
    );
    return toCashRegisterDto(register);
  }

  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateCashRegisterDto,
  ): Promise<CashRegisterDto> {
    const register = await this.registers.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!register) {
      throw notFound('cashRegisterNotFound', 'Cash register not found');
    }
    assertBranch(ctx, register.branch_id);

    if (dto.name !== undefined) {
      register.name = this.validName(dto.name);
      register.name_normalized = normalizeName(register.name);
    }
    // CJA-R2 (no desactivar con sesión abierta) se agrega con las sesiones en B4.
    if (dto.isActive !== undefined) register.is_active = dto.isActive;

    return toCashRegisterDto(await this.registers.save(register));
  }

  private validName(raw: string): string {
    const name = cleanText(raw);
    if (name.length < 2) {
      throw unprocessable(
        'validationFailed',
        'Cash register name is too short',
        {
          fields: { name: ['at least 2 characters'] },
        },
      );
    }
    return name;
  }
}
