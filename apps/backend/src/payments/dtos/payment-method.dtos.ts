import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  API_PAYMENT_METHOD_TYPES,
  type ApiPaymentMethodType,
} from '../payment-method.constants';

/** El efectivo no se crea: cada negocio tiene exactamente uno (PAG-R2). */
const CREATABLE_TYPES = API_PAYMENT_METHOD_TYPES.filter((t) => t !== 'cash');

export class CreatePaymentMethodDto {
  @ApiProperty({ enum: CREATABLE_TYPES })
  @IsIn(CREATABLE_TYPES)
  type: Exclude<ApiPaymentMethodType, 'cash'>;

  @ApiProperty({ example: 'Tigo Money' })
  @IsString()
  @MaxLength(40)
  name: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showOnline?: boolean;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  requiresReference?: boolean;

  @ApiPropertyOptional({ description: 'Datos para el cliente web' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string | null;
}

export class UpdatePaymentMethodDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnline?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiresReference?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  details?: string | null;
}

export class ReorderPaymentMethodsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(100)
  @IsUUID('all', { each: true })
  ids: string[];
}
