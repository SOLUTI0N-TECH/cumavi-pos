import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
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
import { API_SALE_STATUSES, type ApiSaleStatus } from '../sales.mappers';

export class SaleLineInputDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Omitir en productos simples' })
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  quantity: number;

  @ApiPropertyOptional({
    description: 'Precio que vio la app; si cambió responde 409 priceChanged',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  expectedUnitPrice?: number;
}

export class SalePaymentInputDto {
  @ApiProperty()
  @IsUUID()
  paymentMethodId: string;

  @ApiProperty({ example: 100, description: 'Monto aplicado a la venta' })
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0.01)
  amount: number;

  @ApiPropertyOptional({
    example: 200,
    description: 'Entregado por el cliente (solo efectivo da cambio)',
  })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  tendered?: number;

  @ApiPropertyOptional({ example: 'QR-8812' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  reference?: string;
}

export class QuoteSaleDto {
  @ApiPropertyOptional({ example: 10, description: 'Descuento global en Bs' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  discount?: number;

  @ApiProperty({ type: [SaleLineInputDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => SaleLineInputDto)
  lines: SaleLineInputDto[];
}

export class CreateSaleDto extends QuoteSaleDto {
  @ApiProperty({ description: 'Id de la venta, generado por la app' })
  @IsUUID()
  id: string;

  @ApiPropertyOptional({
    description: 'Obligatorio salvo con allow_sale_without_session',
  })
  @IsOptional()
  @IsUUID()
  cashSessionId?: string | null;

  @ApiPropertyOptional({ description: 'Cliente del negocio (opcional)' })
  @IsOptional()
  @IsUUID()
  customerId?: string | null;

  @ApiProperty({ description: 'Reloj del dispositivo (ISO 8601)' })
  @IsDateString()
  soldAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiProperty({ type: [SalePaymentInputDto] })
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];
}

export class CancelSaleDto {
  @ApiProperty({ example: 'Se cobró dos veces' })
  @IsString()
  @MaxLength(300)
  reason: string;
}

export class ReturnLineInputDto {
  @ApiProperty()
  @IsUUID()
  saleLineId: string;

  @ApiProperty({ description: 'Las líneas con 0 se ignoran' })
  @IsInt()
  @Min(0)
  quantity: number;

  @ApiPropertyOptional({ default: true, description: 'Vuelve al stock' })
  @IsOptional()
  @IsBoolean()
  restock?: boolean;
}

export class CreateReturnDto {
  @ApiProperty({ description: 'Id de la devolución, generado por la app' })
  @IsUUID()
  id: string;

  @ApiProperty({ description: 'Sesión abierta donde se devuelve el dinero' })
  @IsUUID()
  cashSessionId: string;

  @ApiProperty({
    description: 'Uno de los métodos de la venta, o el efectivo',
  })
  @IsUUID()
  refundPaymentMethodId: string;

  @ApiProperty({ example: 'Costura fallada' })
  @IsString()
  @MaxLength(300)
  reason: string;

  @ApiProperty({ type: [ReturnLineInputDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ReturnLineInputDto)
  lines: ReturnLineInputDto[];
}

export class ListSalesQuery {
  @ApiPropertyOptional({ description: 'Desde (inclusive), sobre soldAt' })
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Hasta (exclusivo)' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  paymentMethodId?: string;

  @ApiPropertyOptional({ enum: API_SALE_STATUSES })
  @IsOptional()
  @IsIn(API_SALE_STATUSES)
  status?: ApiSaleStatus;

  @ApiPropertyOptional({ description: 'Número exacto (19 para #0019)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  number?: number;

  @ApiPropertyOptional({ description: 'Requiere sale.view_all' })
  @IsOptional()
  @IsUUID()
  cashierId?: string;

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

export class CustomerSalesQuery {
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

export class SalesSummaryQuery {
  @ApiPropertyOptional({
    example: '2026-10-14',
    description: 'Día local del negocio (por defecto, hoy)',
  })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date?: string;

  @ApiPropertyOptional({
    description: 'Desde un momento (ISO 8601) hasta ahora',
  })
  @IsOptional()
  @IsDateString()
  since?: string;
}

export class ListReturnsQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Exclusivo' })
  @IsOptional()
  @IsDateString()
  to?: string;
}
