import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../../common/audit/audit.service';
import type { Paginated } from '../../common/dtos/pagination.dto';
import {
  conflict,
  notFound,
  unprocessable,
} from '../../common/errors/app-error';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import {
  cleanText,
  nationalNumber,
  normalizeEmail,
  normalizeName,
  toBolivianE164,
} from '../../common/text/text';
import { escapeLike } from '../../catalog/products/product-rules';
import {
  CreateSupplierDto,
  ListSuppliersQuery,
  SupplierInputDto,
  UpdateSupplierDto,
} from './dtos/supplier.dtos';
import { Supplier } from './entities/supplier.entity';

export interface SupplierDto {
  id: string;
  name: string;
  nit: string | null;
  contactName: string | null;
  /** Número nacional (8 dígitos). */
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  isActive: boolean;
  createdAt: string;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Proveedores del negocio (docs/modulos/compras.md, B9). */
@Injectable()
export class SuppliersService {
  constructor(
    @InjectRepository(Supplier)
    private readonly suppliers: Repository<Supplier>,
    private readonly audit: AuditService,
  ) {}

  async list(
    ctx: TenantContext,
    query: ListSuppliersQuery,
  ): Promise<Paginated<SupplierDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const qb = this.suppliers
      .createQueryBuilder('s')
      .where('s.business_id = :businessId', { businessId: ctx.businessId })
      .orderBy('s.is_active', 'DESC')
      .addOrderBy('s.name_normalized', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    if (!query.includeInactive) qb.andWhere('s.is_active = true');
    const q = query.q ? cleanText(query.q) : '';
    if (q) {
      qb.andWhere('(s.name_normalized LIKE :name OR s.nit LIKE :nit)', {
        name: `%${escapeLike(normalizeName(q))}%`,
        nit: `%${escapeLike(q)}%`,
      });
    }
    const [rows, total] = await qb.getManyAndCount();
    return { items: rows.map(toSupplierDto), total, page, limit };
  }

  async get(ctx: TenantContext, id: string): Promise<SupplierDto> {
    return toSupplierDto(await this.findOwned(ctx.businessId, id));
  }

  /** Reintentar con el mismo `id` devuelve el mismo proveedor. */
  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreateSupplierDto,
  ): Promise<SupplierDto> {
    if (dto.id) {
      const existing = await this.suppliers.findOne({
        where: { id: dto.id, business_id: ctx.businessId },
      });
      if (existing) return toSupplierDto(existing);
    }
    const id = dto.id ?? randomUUID();
    const fields = this.fields(dto);
    await this.suppliers.insert({
      id,
      business_id: ctx.businessId,
      is_active: true,
      ...fields,
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'supplier.created',
      entity: 'supplier',
      entityId: id,
      data: { name: fields.name },
    });
    return this.get(ctx, id);
  }

  @Transactional()
  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateSupplierDto,
  ): Promise<SupplierDto> {
    const supplier = await this.findOwned(ctx.businessId, id);
    const { isActive, ...input } = dto;
    const fields = this.fields({ ...this.toInput(supplier), ...input });
    const deactivated = isActive === false && supplier.is_active;
    await this.suppliers.update(id, {
      ...fields,
      ...(isActive !== undefined && { is_active: isActive }),
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: deactivated ? 'supplier.deactivated' : 'supplier.updated',
      entity: 'supplier',
      entityId: id,
      data: { name: fields.name },
    });
    return this.get(ctx, id);
  }

  /** Proveedor del negocio (lanza `supplierNotFound`). */
  async findOwned(businessId: string, id: string): Promise<Supplier> {
    const supplier = await this.suppliers.findOne({
      where: { id, business_id: businessId },
    });
    if (!supplier) {
      throw notFound('supplierNotFound', 'Supplier not found', {
        supplierId: id,
      });
    }
    return supplier;
  }

  /** Para una compra o un ingreso nuevos: además debe estar activo. */
  async findUsable(businessId: string, id: string): Promise<Supplier> {
    const supplier = await this.findOwned(businessId, id);
    if (!supplier.is_active) {
      throw conflict('supplierInactive', 'Supplier is inactive', {
        supplierId: id,
      });
    }
    return supplier;
  }

  /** Nombre ≥ 2, celular boliviano y correo opcionales. */
  private fields(input: SupplierInputDto): Partial<Supplier> & {
    name: string;
  } {
    const name = cleanText(input.name ?? '');
    if (name.length < 2) {
      throw unprocessable('validationFailed', 'Name is too short', {
        fields: { name: ['at least 2 characters'] },
      });
    }
    let phone: string | null = null;
    if (input.phone) {
      phone = toBolivianE164(input.phone);
      if (!phone) {
        throw unprocessable('invalidMobileNumber', 'Invalid mobile number');
      }
    }
    const email = input.email ? normalizeEmail(input.email) : null;
    if (email && !EMAIL.test(email)) {
      throw unprocessable('validationFailed', 'Invalid email', {
        fields: { email: ['invalid email'] },
      });
    }
    const text = (value: string | null | undefined) =>
      value ? cleanText(value) || null : null;
    return {
      name,
      name_normalized: normalizeName(name),
      nit: text(input.nit),
      contact_name: text(input.contactName),
      phone_e164: phone,
      email: email || null,
      address: text(input.address),
      note: text(input.note),
    };
  }

  private toInput(supplier: Supplier): SupplierInputDto {
    return {
      name: supplier.name,
      nit: supplier.nit,
      contactName: supplier.contact_name,
      phone: supplier.phone_e164,
      email: supplier.email,
      address: supplier.address,
      note: supplier.note,
    };
  }
}

export function toSupplierDto(supplier: Supplier): SupplierDto {
  return {
    id: supplier.id,
    name: supplier.name,
    nit: supplier.nit,
    contactName: supplier.contact_name,
    phone: supplier.phone_e164 ? nationalNumber(supplier.phone_e164) : null,
    email: supplier.email,
    address: supplier.address,
    note: supplier.note,
    isActive: supplier.is_active,
    createdAt: supplier.created_at.toISOString(),
  };
}
