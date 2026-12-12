import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import type { Paginated } from '../common/dtos/pagination.dto';
import { notFound, unprocessable } from '../common/errors/app-error';
import { centsToNumber, toCents } from '../common/money/money';
import type { TenantContext } from '../common/tenancy/tenant-context';
import {
  cleanText,
  nationalNumber,
  normalizeEmail,
  normalizeName,
  toBolivianE164,
} from '../common/text/text';
import { escapeLike } from '../catalog/products/product-rules';
import {
  CreateCustomerDto,
  CustomerInputDto,
  ListCustomersQuery,
  UpdateCustomerDto,
} from './dtos/customer.dtos';
import { Customer } from './entities/customer.entity';

export interface CustomerDto {
  id: string;
  name: string;
  /** Número nacional (8 dígitos). */
  phone: string | null;
  email: string | null;
  docType: 'ci' | 'nit' | null;
  docNumber: string | null;
  invoiceName: string | null;
  address: string | null;
  note: string | null;
  source: 'pos' | 'onlineOrder';
  /** CLI-R4: ventas no anuladas, netas de devoluciones. */
  totals: { purchases: number; spent: number; lastPurchaseAt: string | null };
  createdAt: string;
}

interface TotalsRow {
  customer_id: string;
  purchases: string;
  spent: string | null;
  last_at: Date | null;
}

/** Clientes del negocio (docs/modulos/clientes.md, B6). */
@Injectable()
export class CustomersService {
  constructor(
    @InjectRepository(Customer)
    private readonly customers: Repository<Customer>,
    private readonly audit: AuditService,
  ) {}

  async list(
    ctx: TenantContext,
    query: ListCustomersQuery,
  ): Promise<Paginated<CustomerDto>> {
    const page = query.page ?? 1;
    const limit = query.limit ?? 30;
    const qb = this.customers
      .createQueryBuilder('c')
      .where('c.business_id = :businessId', { businessId: ctx.businessId })
      .orderBy('c.name_normalized', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);
    const q = query.q ? cleanText(query.q) : '';
    if (q) {
      const digits = q.replace(/\D/g, '');
      qb.andWhere(
        `(c.name_normalized LIKE :name OR c.doc_number LIKE :doc${
          digits.length >= 3 ? ' OR c.phone_e164 LIKE :phone' : ''
        })`,
        {
          name: `%${escapeLike(normalizeName(q))}%`,
          doc: `%${escapeLike(q)}%`,
          phone: `%${digits}%`,
        },
      );
    }
    const [rows, total] = await qb.getManyAndCount();
    const totals = await this.totals(rows.map((r) => r.id));
    return {
      items: rows.map((row) => this.toDto(row, totals.get(row.id))),
      total,
      page,
      limit,
    };
  }

  async get(ctx: TenantContext, id: string): Promise<CustomerDto> {
    const customer = await this.findOwned(ctx, id);
    const totals = await this.totals([id]);
    return this.toDto(customer, totals.get(id));
  }

  /** Reintentar con el mismo `id` devuelve el mismo cliente. */
  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreateCustomerDto,
  ): Promise<CustomerDto> {
    if (dto.id) {
      const existing = await this.customers.findOne({
        where: { id: dto.id, business_id: ctx.businessId },
      });
      if (existing) return this.get(ctx, existing.id);
    }
    const id = dto.id ?? randomUUID();
    await this.customers.insert({
      id,
      business_id: ctx.businessId,
      source: 'pos',
      ...this.fields(dto),
    });
    return this.get(ctx, id);
  }

  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateCustomerDto,
  ): Promise<CustomerDto> {
    const customer = await this.findOwned(ctx, id);
    const merged = { ...this.toInput(customer), ...dto };
    await this.customers.update(id, this.fields(merged));
    return this.get(ctx, id);
  }

  /** Borrado lógico (CLI-R3): las ventas conservan el cliente. */
  @Transactional()
  async remove(ctx: TenantContext, id: string): Promise<void> {
    const customer = await this.findOwned(ctx, id);
    await this.customers.softDelete(id);
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'customer.deleted',
      entity: 'customer',
      entityId: id,
      data: { name: customer.name },
    });
  }

  /**
   * Pedido web (CLI-R2): busca por celular y, si no existe, lo crea con
   * `source = online_order`. Nunca sobrescribe a un cliente existente.
   */
  async upsertByPhone(
    businessId: string,
    input: { name: string; phone: string; address?: string | null },
  ): Promise<Customer> {
    const phone = toBolivianE164(input.phone);
    if (!phone) {
      throw unprocessable('invalidMobileNumber', 'Invalid mobile number');
    }
    const existing = await this.customers.findOne({
      where: { business_id: businessId, phone_e164: phone },
    });
    if (existing) return existing;
    const name = cleanText(input.name).slice(0, 120);
    // Dos pedidos simultáneos del mismo celular: el segundo reutiliza.
    await this.customers
      .createQueryBuilder()
      .insert()
      .values({
        id: randomUUID(),
        business_id: businessId,
        name,
        name_normalized: normalizeName(name),
        phone_e164: phone,
        address: input.address ? cleanText(input.address).slice(0, 200) : null,
        source: 'online_order',
      })
      .orIgnore()
      .execute();
    return this.customers.findOneOrFail({
      where: { business_id: businessId, phone_e164: phone },
    });
  }

  /** Cliente del negocio para una venta (lanza `customerNotFound`). */
  async findOwned(ctx: TenantContext, id: string): Promise<Customer> {
    const customer = await this.customers.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!customer) {
      throw notFound('customerNotFound', 'Customer not found', {
        customerId: id,
      });
    }
    return customer;
  }

  /** CLI-R1: nombre ≥ 2, celular boliviano opcional (único por constraint). */
  private fields(input: CustomerInputDto): Partial<Customer> {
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
    const text = (value: string | null | undefined) =>
      value ? cleanText(value) || null : null;
    return {
      name,
      name_normalized: normalizeName(name),
      phone_e164: phone,
      email: input.email ? normalizeEmail(input.email) : null,
      doc_type: input.docType ?? null,
      doc_number: text(input.docNumber),
      invoice_name: text(input.invoiceName),
      address: text(input.address),
      note: text(input.note),
    };
  }

  private toInput(customer: Customer): CustomerInputDto {
    return {
      name: customer.name,
      phone: customer.phone_e164,
      email: customer.email,
      docType: customer.doc_type,
      docNumber: customer.doc_number,
      invoiceName: customer.invoice_name,
      address: customer.address,
      note: customer.note,
    };
  }

  private async totals(ids: string[]): Promise<Map<string, TotalsRow>> {
    if (!ids.length) return new Map();
    const rows: TotalsRow[] = await this.customers.query(
      `SELECT s.customer_id, COUNT(*) AS purchases,
              SUM(s.total - COALESCE(r.refunded, 0)) AS spent,
              MAX(s.sold_at) AS last_at
       FROM sales s
       LEFT JOIN (SELECT sale_id, SUM(amount) AS refunded
                  FROM sale_returns GROUP BY sale_id) r ON r.sale_id = s.id
       WHERE s.customer_id = ANY($1) AND s.status <> 'cancelled'
       GROUP BY s.customer_id`,
      [ids],
    );
    return new Map(rows.map((row) => [row.customer_id, row]));
  }

  private toDto(customer: Customer, totals?: TotalsRow): CustomerDto {
    return {
      id: customer.id,
      name: customer.name,
      phone: customer.phone_e164 ? nationalNumber(customer.phone_e164) : null,
      email: customer.email,
      docType: customer.doc_type,
      docNumber: customer.doc_number,
      invoiceName: customer.invoice_name,
      address: customer.address,
      note: customer.note,
      source: customer.source === 'online_order' ? 'onlineOrder' : 'pos',
      totals: {
        purchases: Number(totals?.purchases ?? 0),
        spent: totals?.spent ? centsToNumber(toCents(totals.spent)) : 0,
        lastPurchaseAt: totals?.last_at?.toISOString() ?? null,
      },
      createdAt: customer.created_at.toISOString(),
    };
  }
}
