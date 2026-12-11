import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { API_MOVEMENT_TYPES, ApiMovementType } from '../stock.mappers';

const toList = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : value;

export const API_ADJUSTMENT_REASONS = [
  'count',
  'damage',
  'loss',
  'other',
] as const;
export type ApiAdjustmentReason = (typeof API_ADJUSTMENT_REASONS)[number];

export class StockMovementLineDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Omitir en productos simples' })
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiPropertyOptional({ description: 'Ingreso: unidades que entran (> 0)' })
  @IsOptional()
  @IsInt()
  quantity?: number;

  @ApiPropertyOptional({ description: 'Ajuste: + agrega, − quita' })
  @IsOptional()
  @IsInt()
  delta?: number;

  @ApiPropertyOptional({
    description: 'Ajuste por conteo: el servidor calcula la diferencia',
  })
  @IsOptional()
  @IsInt()
  countedQuantity?: number;

  @ApiPropertyOptional({ enum: API_ADJUSTMENT_REASONS })
  @IsOptional()
  @IsIn(API_ADJUSTMENT_REASONS)
  reason?: ApiAdjustmentReason;

  @ApiPropertyOptional({ description: 'Ingreso: costo unitario' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  unitCost?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CreateStockMovementsDto {
  @ApiProperty({ description: 'Id del lote, generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty({ enum: ['receipt', 'adjustment'] })
  @IsIn(['receipt', 'adjustment'])
  kind: 'receipt' | 'adjustment';

  @ApiPropertyOptional({ description: 'Proveedor del negocio (B9)' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;

  @ApiPropertyOptional({ description: 'Texto libre si no hay supplierId' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  supplierName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: [StockMovementLineDto] })
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => StockMovementLineDto)
  lines: StockMovementLineDto[];
}

export class ListStockMovementsQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string;

  @ApiPropertyOptional({
    description: `Separados por coma: ${API_MOVEMENT_TYPES.join(', ')}`,
  })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsIn(API_MOVEMENT_TYPES, { each: true })
  types?: ApiMovementType[];

  @ApiPropertyOptional({ description: 'Desde (inclusive), ISO 8601' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Hasta (exclusivo), ISO 8601' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  cursor?: string;

  @ApiPropertyOptional({ default: 50, maximum: 200 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;
}

export class StockQuery {
  @ApiProperty({ description: 'Ids de variantes separados por coma' })
  @Transform(toList)
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('all', { each: true })
  variantIds: string[];
}

export class TransferLineDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty()
  @IsInt()
  quantity: number;
}

export class CreateTransferDto {
  @ApiProperty({ description: 'Id generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsUUID()
  toBranchId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: [TransferLineDto] })
  @IsArray()
  @ArrayMaxSize(300)
  @ValidateNested({ each: true })
  @Type(() => TransferLineDto)
  lines: TransferLineDto[];
}

export class ReceiveLineDto {
  @ApiProperty()
  @IsUUID()
  variantId: string;

  @ApiProperty()
  @IsInt()
  quantityReceived: number;
}

export class ReceiveTransferDto {
  @ApiPropertyOptional({
    type: [ReceiveLineDto],
    description: 'Líneas no enviadas se reciben completas',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReceiveLineDto)
  lines?: ReceiveLineDto[];
}

export class ListTransfersQuery {
  @ApiPropertyOptional({ enum: ['draft', 'sent', 'received', 'cancelled'] })
  @IsOptional()
  @IsIn(['draft', 'sent', 'received', 'cancelled'])
  status?: 'draft' | 'sent' | 'received' | 'cancelled';

  @ApiPropertyOptional({ enum: ['in', 'out'] })
  @IsOptional()
  @IsIn(['in', 'out'])
  direction?: 'in' | 'out';
}

export class MinStockItemDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Omitir en productos simples' })
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty({
    nullable: true,
    description: 'Mínimo en la sucursal activa; null = el umbral del negocio',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(1_000_000)
  minStock: number | null;
}

export class SetMinStockDto {
  @ApiProperty({ type: [MinStockItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MinStockItemDto)
  items: MinStockItemDto[];
}

export class ReorderQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'Último proveedor de la variante' })
  @IsOptional()
  @IsUUID()
  supplierId?: string;
}
