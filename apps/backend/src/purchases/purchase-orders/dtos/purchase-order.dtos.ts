import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  PURCHASE_PAYMENT_STATUSES,
  PURCHASE_STATUSES,
} from '../entities/purchase-order.entity';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Estados en la API (camelCase, como la app). */
export const API_PURCHASE_STATUSES = [
  'draft',
  'confirmed',
  'partiallyReceived',
  'received',
  'cancelled',
] as const;
export type ApiPurchaseStatus = (typeof API_PURCHASE_STATUSES)[number];

const toList = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : value;

export class PurchaseOrderLineInputDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty({ example: 10 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiProperty({
    example: 20,
    description: 'Costo unitario antes de descuentos',
  })
  @IsNumber({ maxDecimalPlaces: 2 })
  unitCost: number;

  @ApiPropertyOptional({
    example: 0,
    description: 'Descuento de la línea (monto)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  discountAmount?: number;
}

export class PurchaseOrderInputDto {
  @ApiProperty()
  @IsUUID()
  supplierId: string;

  @ApiPropertyOptional({
    description: 'Sucursal destino; por defecto la activa',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ example: '2026-12-15' })
  @IsOptional()
  @Matches(DATE)
  expectedDate?: string | null;

  @ApiPropertyOptional({
    example: '2027-01-15',
    description: 'Vencimiento del pago',
  })
  @IsOptional()
  @Matches(DATE)
  dueDate?: string | null;

  @ApiPropertyOptional({ description: 'Descuento global (monto)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  discountAmount?: number;

  @ApiPropertyOptional({ description: 'Impuesto (monto)' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  taxAmount?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiProperty({ type: [PurchaseOrderLineInputDto] })
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => PurchaseOrderLineInputDto)
  lines: PurchaseOrderLineInputDto[];
}

export class CreatePurchaseOrderDto extends PurchaseOrderInputDto {
  @ApiProperty({ description: 'Id generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty({ description: 'Sucursal destino' })
  @IsUUID()
  declare branchId: string;
}

export class ReceivePurchaseLineDto {
  @ApiProperty()
  @IsUUID()
  orderLineId: string;

  @ApiProperty()
  @IsInt()
  quantity: number;
}

export class ReceivePurchaseDto {
  @ApiProperty({ description: 'Id de la recepción, generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty({ type: [ReceivePurchaseLineDto] })
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => ReceivePurchaseLineDto)
  lines: ReceivePurchaseLineDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CancelPurchaseDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class PayPurchaseDto {
  @ApiProperty({ description: 'Id del pago, generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsUUID()
  paymentMethodId: string;

  @ApiProperty({ example: 50 })
  @IsNumber({ maxDecimalPlaces: 2 })
  amount: number;

  @ApiPropertyOptional({ description: 'Nº de transferencia, cheque…' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  reference?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({
    description:
      'Sesión de caja abierta de la que sale el efectivo (método en efectivo)',
  })
  @IsOptional()
  @IsUUID()
  fromCashSessionId?: string;
}

export class PayablesQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({
    description: 'Solo las que vencen hasta esta fecha (YYYY-MM-DD)',
  })
  @IsOptional()
  @Matches(DATE)
  dueBefore?: string;
}

export class ListPurchaseOrdersQuery {
  @ApiPropertyOptional({
    description: 'Estados separados por coma',
    enum: API_PURCHASE_STATUSES,
    isArray: true,
  })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsIn(API_PURCHASE_STATUSES, { each: true })
  status?: ApiPurchaseStatus[];

  @ApiPropertyOptional({ enum: PURCHASE_PAYMENT_STATUSES })
  @IsOptional()
  @IsIn(PURCHASE_PAYMENT_STATUSES)
  paymentStatus?: (typeof PURCHASE_PAYMENT_STATUSES)[number];

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ default: 30, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export function toDbPurchaseStatus(
  status: ApiPurchaseStatus,
): (typeof PURCHASE_STATUSES)[number] {
  return status === 'partiallyReceived' ? 'partially_received' : status;
}

export function toApiPurchaseStatus(
  status: (typeof PURCHASE_STATUSES)[number],
): ApiPurchaseStatus {
  return status === 'partially_received' ? 'partiallyReceived' : status;
}
