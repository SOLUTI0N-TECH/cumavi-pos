import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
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
import { SalePaymentInputDto } from '../../sales/dtos/sale.dtos';
import { ORDER_STATUSES, type OrderStatus } from '../entities/order.entity';

const toList = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : value;

export class OrderCustomerInputDto {
  @ApiProperty({ example: 'María Flores' })
  @IsString()
  @MaxLength(120)
  name: string;

  @ApiProperty({ example: '71234567' })
  @IsString()
  @MaxLength(20)
  phone: string;

  @ApiPropertyOptional({ description: 'Obligatoria para envío' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  note?: string;
}

export class OrderLineInputDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ description: 'Omitir en productos simples' })
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty()
  @IsInt()
  @Min(1)
  @Max(999)
  quantity: number;

  @ApiPropertyOptional({ description: 'Precio que vio el cliente' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  expectedUnitPrice?: number;
}

/** Pedido desde la web (sin cuenta). */
export class PlaceOrderDto {
  @ApiProperty({ description: 'Generado por la web (reintentos sin duplicar)' })
  @IsUUID()
  id: string;

  @ApiPropertyOptional({ description: 'Sucursal de retiro (pickup)' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ enum: ['pickup', 'delivery'] })
  @IsIn(['pickup', 'delivery'])
  fulfillment: 'pickup' | 'delivery';

  @ApiProperty({ type: OrderCustomerInputDto })
  @ValidateNested()
  @Type(() => OrderCustomerInputDto)
  customer: OrderCustomerInputDto;

  @ApiProperty()
  @IsUUID()
  paymentMethodId: string;

  @ApiProperty({ type: [OrderLineInputDto] })
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OrderLineInputDto)
  lines: OrderLineInputDto[];
}

export class ListOrdersQuery {
  @ApiPropertyOptional({
    description: `Separados por coma: ${ORDER_STATUSES.join(', ')}`,
  })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsIn(ORDER_STATUSES, { each: true })
  status?: OrderStatus[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  from?: string;

  @ApiPropertyOptional({ description: 'Exclusivo' })
  @IsOptional()
  @IsDateString()
  to?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class OrderLineEditDto {
  @ApiProperty({ description: 'Id de la línea del pedido' })
  @IsUUID()
  id: string;

  @ApiProperty({ description: '0 quita la línea' })
  @IsInt()
  @Min(0)
  @Max(999)
  quantity: number;
}

/** ECO-R10: cantidades y costo de envío (nuevo o confirmado). */
export class EditOrderDto {
  @ApiPropertyOptional({ type: [OrderLineEditDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => OrderLineEditDto)
  lines?: OrderLineEditDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  deliveryFee?: number;
}

export class ChangeOrderStatusDto {
  @ApiProperty({ enum: ['confirmed', 'ready', 'cancelled'] })
  @IsIn(['confirmed', 'ready', 'cancelled'])
  to: 'confirmed' | 'ready' | 'cancelled';

  @ApiPropertyOptional({ description: 'Obligatoria al cancelar' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  note?: string;

  @ApiPropertyOptional({ description: 'Al confirmar: costo de envío' })
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  deliveryFee?: number;
}

/** "Cobrar pedido": crea la venta (ECO-R9). */
export class CheckoutOrderDto {
  @ApiProperty({ description: 'Id de la venta, generado por la app' })
  @IsUUID()
  saleId: string;

  @ApiProperty()
  @IsUUID()
  cashSessionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  soldAt?: string;

  @ApiProperty({ type: [SalePaymentInputDto] })
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => SalePaymentInputDto)
  payments: SalePaymentInputDto[];
}
