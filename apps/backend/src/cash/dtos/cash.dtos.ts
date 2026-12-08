import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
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
} from 'class-validator';

export const API_CASH_MOVEMENT_REASONS = [
  'changeFund',
  'expense',
  'withdrawal',
  'supplierPayment',
  'other',
] as const;
export type ApiCashMovementReason = (typeof API_CASH_MOVEMENT_REASONS)[number];

export class OpenCashSessionDto {
  @ApiProperty({ description: 'Id de la sesión, generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty()
  @IsUUID()
  cashRegisterId: string;

  @ApiProperty({ example: 200 })
  @IsNumber({ maxDecimalPlaces: 2 })
  openingAmount: number;
}

export class CloseCashSessionDto {
  @ApiProperty({ example: 1675.5 })
  @IsNumber({ maxDecimalPlaces: 2 })
  countedAmount: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class CreateCashMovementDto {
  @ApiProperty({ description: 'Id del movimiento, generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty({ enum: ['in', 'out'] })
  @IsIn(['in', 'out'])
  type: 'in' | 'out';

  @ApiProperty({ example: 50 })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiProperty({ enum: API_CASH_MOVEMENT_REASONS })
  @IsIn(API_CASH_MOVEMENT_REASONS)
  reason: ApiCashMovementReason;

  @ApiPropertyOptional({ example: 'Compra de bolsas' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @ApiPropertyOptional({
    description:
      'Foto del comprobante subida con POST /v1/cash-movements/photos',
  })
  @IsOptional()
  @IsUUID()
  photoFileId?: string | null;
}

export class ListCashSessionsQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  registerId?: string;

  @ApiPropertyOptional({ enum: ['open', 'closed'] })
  @IsOptional()
  @IsIn(['open', 'closed'])
  status?: 'open' | 'closed';

  @ApiPropertyOptional({ description: 'Apertura desde (inclusive)' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Apertura hasta (exclusivo)' })
  @IsOptional()
  @IsDateString()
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
