import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { conflict, notFound, unprocessable } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { cleanText, normalizeName } from '../common/text/text';
import type { BufferedFile } from '../files/files.service';
import { FilesService } from '../files/files.service';
import {
  CreatePaymentMethodDto,
  UpdatePaymentMethodDto,
} from './dtos/payment-method.dtos';
import { PaymentMethod } from './entities/payment-method.entity';
import { toDbPaymentMethodType } from './payment-method.constants';
import {
  PaymentMethodDto,
  toPaymentMethodDto,
} from './payment-methods.mappers';

/** Métodos de pago del negocio (docs/modulos/metodos-de-pago.md). */
@Injectable()
export class PaymentMethodsService {
  constructor(
    @InjectRepository(PaymentMethod)
    private readonly methods: Repository<PaymentMethod>,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  async list(
    ctx: TenantContext,
    includeInactive: boolean,
  ): Promise<PaymentMethodDto[]> {
    const rows = await this.methods.find({
      where: {
        business_id: ctx.businessId,
        ...(includeInactive ? {} : { is_active: true }),
      },
      order: { sort_order: 'ASC', name: 'ASC' },
    });
    const qrUrls = await this.files.urlsByIds(rows.map((m) => m.qr_file_id));
    return rows.map((m) => toPaymentMethodDto(m, qrUrls));
  }

  /** Va al final. Nombre repetido → `paymentMethodNameTaken` (constraint). */
  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreatePaymentMethodDto,
  ): Promise<PaymentMethodDto> {
    const name = this.validName(dto.name);
    const [{ next }]: Array<{ next: number }> = await this.methods.query(
      `SELECT COALESCE(MAX(sort_order) + 1, 0) AS next
       FROM payment_methods WHERE business_id = $1 AND deleted_at IS NULL`,
      [ctx.businessId],
    );
    const saved = await this.methods.save(
      this.methods.create({
        business_id: ctx.businessId,
        type: toDbPaymentMethodType(dto.type),
        name,
        name_normalized: normalizeName(name),
        is_cash: false,
        show_online: dto.showOnline ?? true,
        requires_reference: dto.requiresReference ?? false,
        details: dto.details ? cleanText(dto.details) : null,
        sort_order: next,
      }),
    );
    return toPaymentMethodDto(saved, new Map());
  }

  @Transactional()
  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdatePaymentMethodDto,
  ): Promise<PaymentMethodDto> {
    const method = await this.findOwned(ctx, id);
    if (dto.name !== undefined) {
      method.name = this.validName(dto.name);
      method.name_normalized = normalizeName(method.name);
    }
    if (dto.isActive === false && method.is_active) {
      await this.assertAnotherActive(ctx, id);
    }
    if (dto.isActive !== undefined) method.is_active = dto.isActive;
    if (dto.showOnline !== undefined) method.show_online = dto.showOnline;
    if (dto.requiresReference !== undefined) {
      method.requires_reference = dto.requiresReference;
    }
    const detailsChanged = dto.details !== undefined;
    if (detailsChanged) {
      method.details = dto.details ? cleanText(dto.details) : null;
    }
    const saved = await this.methods.save(method);
    // Datos para cobrar: riesgo de fraude interno (metodos-de-pago.md §11).
    if (detailsChanged) {
      await this.logUpdated(ctx, saved, { details: saved.details });
    }
    return this.dtoOf(saved);
  }

  /** Todos los métodos activos en el nuevo orden. */
  @Transactional()
  async reorder(ctx: TenantContext, ids: string[]): Promise<void> {
    const active = await this.methods.find({
      where: { business_id: ctx.businessId, is_active: true },
      select: { id: true },
    });
    const expected = new Set(active.map((m) => m.id));
    const unknown = ids.find((id) => !expected.has(id));
    if (unknown) {
      throw notFound('paymentMethodNotFound', 'Payment method not found', {
        paymentMethodId: unknown,
      });
    }
    if (new Set(ids).size !== ids.length || ids.length !== expected.size) {
      throw unprocessable(
        'validationFailed',
        'Send every active payment method exactly once',
      );
    }
    await this.methods.query(
      `UPDATE payment_methods m SET sort_order = o.position, updated_at = now()
       FROM unnest($2::uuid[]) WITH ORDINALITY AS o(id, position)
       WHERE m.id = o.id AND m.business_id = $1`,
      [ctx.businessId, ids],
    );
  }

  /** Reemplaza la imagen del QR fijo. */
  @Transactional()
  async uploadQr(
    ctx: TenantContext,
    id: string,
    file: BufferedFile | undefined,
  ): Promise<PaymentMethodDto> {
    const method = await this.findOwned(ctx, id);
    const stored = await this.files.uploadImage({
      file,
      ownerUserId: ctx.userId,
      businessId: ctx.businessId,
      purpose: 'payment_qr',
    });
    method.qr_file_id = stored.id;
    const saved = await this.methods.save(method);
    await this.logUpdated(ctx, saved, { qrFileId: stored.id });
    return this.dtoOf(saved);
  }

  async findOwned(ctx: TenantContext, id: string): Promise<PaymentMethod> {
    const method = await this.methods.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!method) {
      throw notFound('paymentMethodNotFound', 'Payment method not found', {
        paymentMethodId: id,
      });
    }
    return method;
  }

  /** Métodos activos del negocio para cobrar; si alguno no lo es, 404. */
  async findUsable(
    ctx: TenantContext,
    ids: string[],
  ): Promise<Map<string, PaymentMethod>> {
    const unique = [...new Set(ids)];
    const rows = unique.length
      ? await this.methods.find({
          where: {
            id: In(unique),
            business_id: ctx.businessId,
            is_active: true,
          },
        })
      : [];
    const missing = unique.find((id) => !rows.some((m) => m.id === id));
    if (missing) {
      throw notFound('paymentMethodNotFound', 'Payment method not found', {
        paymentMethodId: missing,
      });
    }
    return new Map(rows.map((m) => [m.id, m]));
  }

  /** El único método en efectivo del negocio (puede estar inactivo). */
  async cashMethod(ctx: TenantContext): Promise<PaymentMethod> {
    const method = await this.methods.findOne({
      where: { business_id: ctx.businessId, type: 'cash' },
    });
    if (!method) {
      throw notFound('paymentMethodNotFound', 'Cash method not found');
    }
    return method;
  }

  /** PAG-R2: siempre queda al menos un método activo. */
  private async assertAnotherActive(ctx: TenantContext, id: string) {
    // Bloquea los activos: dos desactivaciones a la vez no dejan cero.
    const active: Array<{ id: string }> = await this.methods.query(
      `SELECT id FROM payment_methods
       WHERE business_id = $1 AND is_active AND deleted_at IS NULL
       FOR UPDATE`,
      [ctx.businessId],
    );
    if (!active.some((m) => m.id !== id)) {
      throw conflict(
        'paymentMethodRequired',
        'Keep at least one active payment method',
      );
    }
  }

  private async dtoOf(method: PaymentMethod) {
    return toPaymentMethodDto(
      method,
      await this.files.urlsByIds([method.qr_file_id]),
    );
  }

  private logUpdated(
    ctx: TenantContext,
    method: PaymentMethod,
    data: Record<string, unknown>,
  ) {
    return this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'payment_method.updated',
      entity: 'payment_method',
      entityId: method.id,
      data,
    });
  }

  private validName(raw: string): string {
    const name = cleanText(raw);
    if (name.length < 2) {
      throw unprocessable('validationFailed', 'Name is too short', {
        fields: { name: ['at least 2 characters'] },
      });
    }
    return name;
  }
}
