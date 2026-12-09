import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Not, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '../common/errors/app-error';
import {
  can,
  canAccessBranch,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { AuditService } from '../common/audit/audit.service';
import { cleanText, normalizeName, toBolivianE164 } from '../common/text/text';
import { DEFAULT_CASH_REGISTER_NAME } from './business.constants';
import { BranchDto, toBranchDto } from './business.mappers';
import {
  CreateBranchDto,
  OpeningHourDto,
  UpdateBranchDto,
} from './dtos/branch.dtos';
import { BranchOpeningHour } from './entities/branch-opening-hour.entity';
import { Branch } from './entities/branch.entity';
import { CashRegister } from './entities/cash-register.entity';

const CODE_PATTERN = /^[A-Z0-9]{1,6}$/;

/** Minutos desde 00:00 de "HH:mm". */
const minutes = (time: string) => {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
};

/** Horario válido: cierre después de apertura y sin solapes el mismo día. */
export function validateOpeningHours(hours: OpeningHourDto[]): void {
  const byDay = new Map<number, Array<[number, number]>>();
  for (const hour of hours) {
    const range: [number, number] = [minutes(hour.opens), minutes(hour.closes)];
    if (range[1] <= range[0]) {
      throw unprocessable(
        'invalidOpeningHours',
        'Closing time must be after opening time',
        {
          hour,
        },
      );
    }
    byDay.set(hour.weekday, [...(byDay.get(hour.weekday) ?? []), range]);
  }
  for (const [weekday, ranges] of byDay) {
    ranges.sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < ranges.length; i++) {
      if (ranges[i][0] < ranges[i - 1][1]) {
        throw unprocessable('invalidOpeningHours', 'Opening hours overlap', {
          weekday,
        });
      }
    }
  }
}

@Injectable()
export class BranchesService {
  constructor(
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    @InjectRepository(BranchOpeningHour)
    private readonly hours: Repository<BranchOpeningHour>,
    @InjectRepository(CashRegister)
    private readonly cashRegisters: Repository<CashRegister>,
    private readonly audit: AuditService,
  ) {}

  /**
   * Quien administra sucursales ve todas (también inactivas si lo pide); el
   * resto solo las activas que tiene permitidas.
   */
  async list(
    ctx: TenantContext,
    includeInactive = false,
  ): Promise<BranchDto[]> {
    const manager = can(ctx, 'branch.manage');
    const branches = await this.branches.find({
      where: {
        business_id: ctx.businessId,
        ...(!(manager && includeInactive) && { is_active: true }),
      },
      relations: { opening_hours: true },
      order: { is_default: 'DESC', name: 'ASC' },
    });
    return branches
      .filter((branch) => manager || canAccessBranch(ctx, branch.id))
      .map(toBranchDto);
  }

  async get(ctx: TenantContext, id: string): Promise<BranchDto> {
    const branch = await this.findOwned(ctx, id, {
      opening_hours: true,
      cash_registers: true,
    });
    if (!can(ctx, 'branch.manage') && !canAccessBranch(ctx, id)) {
      throw forbidden('branchForbidden', 'Branch not allowed', {
        branchId: id,
      });
    }
    return toBranchDto(branch);
  }

  /** Nueva sucursal con "Caja 1"; su stock empieza en 0 (SUC-R6). */
  @Transactional()
  async create(ctx: TenantContext, dto: CreateBranchDto): Promise<BranchDto> {
    const name = this.validName(dto.name);
    const code = dto.code
      ? this.validCode(dto.code)
      : await this.nextCode(ctx.businessId);

    const branch = await this.branches.save(
      this.branches.create({
        business_id: ctx.businessId,
        name,
        name_normalized: normalizeName(name),
        code,
        ...this.fields(dto),
      }),
    );
    await this.cashRegisters.insert({
      business_id: ctx.businessId,
      branch_id: branch.id,
      name: DEFAULT_CASH_REGISTER_NAME,
      name_normalized: normalizeName(DEFAULT_CASH_REGISTER_NAME),
    });
    return this.get(ctx, branch.id);
  }

  @Transactional()
  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateBranchDto,
  ): Promise<BranchDto> {
    const branch = await this.findOwned(ctx, id);
    const wasActive = branch.is_active;
    const wasDefault = branch.is_default;

    if (dto.name !== undefined) {
      branch.name = this.validName(dto.name);
      branch.name_normalized = normalizeName(branch.name);
    }
    if (dto.code !== undefined) branch.code = this.validCode(dto.code);
    Object.assign(branch, this.fields(dto));

    if (dto.isActive === false && branch.is_active) {
      // SUC-R1: siempre queda una principal activa.
      if (branch.is_default) {
        throw conflict(
          'defaultBranchRequired',
          'Choose another default branch before deactivating this one',
        );
      }
      const otherActive = await this.branches.count({
        where: { business_id: ctx.businessId, is_active: true, id: Not(id) },
      });
      if (otherActive === 0) {
        throw conflict(
          'lastActiveBranch',
          'A business needs one active branch',
        );
      }
      // SUC-R3: sin cajas abiertas (los pedidos pendientes se agregan en B7).
      const [{ count }]: Array<{ count: string }> = await this.branches.query(
        `SELECT COUNT(*) AS count FROM cash_sessions
         WHERE branch_id = $1 AND status = 'open'`,
        [id],
      );
      if (Number(count) > 0) {
        throw conflict(
          'cashSessionHasPendingWork',
          'Close the open cash sessions of this branch first',
        );
      }
    }
    if (dto.isActive !== undefined) branch.is_active = dto.isActive;

    if (dto.isDefault === false && branch.is_default) {
      throw conflict(
        'defaultBranchRequired',
        'Mark another branch as default instead',
      );
    }
    if (dto.isDefault === true && !branch.is_default) {
      if (!branch.is_active) {
        throw conflict(
          'defaultBranchRequired',
          'The default branch must be active',
        );
      }
      // Primero se quita la anterior: el índice único admite una sola.
      await this.branches.update(
        { business_id: ctx.businessId, is_default: true },
        { is_default: false },
      );
      branch.is_default = true;
    }

    await this.branches.save(branch);
    const action =
      wasActive && !branch.is_active
        ? 'branch.deactivated'
        : !wasDefault && branch.is_default
          ? 'branch.default_changed'
          : null;
    if (action) {
      await this.audit.log({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action,
        entity: 'branch',
        entityId: id,
        data: { name: branch.name },
      });
    }
    return this.get(ctx, id);
  }

  /** Reemplaza el horario completo. */
  @Transactional()
  async setOpeningHours(
    ctx: TenantContext,
    id: string,
    hours: OpeningHourDto[],
  ): Promise<BranchDto> {
    await this.findOwned(ctx, id);
    validateOpeningHours(hours);
    await this.hours.delete({ branch_id: id });
    if (hours.length) {
      await this.hours.insert(
        hours.map((hour) => ({
          branch_id: id,
          weekday: hour.weekday,
          opens: hour.opens,
          closes: hour.closes,
        })),
      );
    }
    return this.get(ctx, id);
  }

  async findOwned(
    ctx: TenantContext,
    id: string,
    relations?: { opening_hours?: boolean; cash_registers?: boolean },
  ): Promise<Branch> {
    const branch = await this.branches.findOne({
      where: { id, business_id: ctx.businessId },
      relations,
    });
    if (!branch) throw notFound('branchNotFound', 'Branch not found');
    return branch;
  }

  private validName(raw: string): string {
    const name = cleanText(raw);
    if (name.length < 2) {
      throw unprocessable('validationFailed', 'Branch name is too short', {
        fields: { name: ['at least 2 characters'] },
      });
    }
    return name;
  }

  private validCode(raw: string): string {
    const code = raw.trim().toUpperCase();
    if (!CODE_PATTERN.test(code)) {
      throw unprocessable('validationFailed', 'Invalid branch code', {
        fields: { code: ['1-6 letters or digits'] },
      });
    }
    return code;
  }

  /** C1, C2… el siguiente número libre. */
  private async nextCode(businessId: string): Promise<string> {
    const rows = await this.branches.find({
      where: { business_id: businessId },
      select: { code: true },
      withDeleted: true,
    });
    const used = rows
      .map((row) => /^C(\d+)$/.exec(row.code)?.[1])
      .filter((n): n is string => !!n)
      .map(Number);
    return `C${Math.max(0, ...used) + 1}`;
  }

  /** Campos opcionales comunes a crear y editar. */
  private fields(dto: CreateBranchDto | UpdateBranchDto): Partial<Branch> {
    const fields: Partial<Branch> = {};
    if (dto.department !== undefined) fields.department = dto.department;
    if (dto.city !== undefined)
      fields.city = dto.city ? cleanText(dto.city) : null;
    if (dto.zone !== undefined)
      fields.zone = dto.zone ? cleanText(dto.zone) : null;
    if (dto.address !== undefined) {
      fields.address = dto.address ? cleanText(dto.address) : null;
    }
    if (dto.lat !== undefined)
      fields.lat = dto.lat === null ? null : String(dto.lat);
    if (dto.lng !== undefined)
      fields.lng = dto.lng === null ? null : String(dto.lng);
    if (dto.phone !== undefined) fields.phone = dto.phone?.trim() || null;
    if (dto.whatsapp !== undefined) {
      if (dto.whatsapp) {
        const whatsapp = toBolivianE164(dto.whatsapp);
        if (!whatsapp) {
          throw unprocessable('invalidMobileNumber', 'Invalid WhatsApp number');
        }
        fields.whatsapp = whatsapp;
      } else {
        fields.whatsapp = null;
      }
    }
    if (dto.sellsOnline !== undefined) fields.sells_online = dto.sellsOnline;
    if (dto.pickupEnabled !== undefined)
      fields.pickup_enabled = dto.pickupEnabled;
    if (dto.deliveryEnabled !== undefined) {
      fields.delivery_enabled = dto.deliveryEnabled;
    }
    return fields;
  }
}
