import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  PAYMENT_METHOD_TYPES,
  type PaymentMethodType,
} from '../../payments/payment-method.constants';
import {
  BOLIVIA_DEPARTMENTS,
  BUSINESS_TYPES,
  COST_UPDATE_MODES,
  type BoliviaDepartment,
  type BusinessType,
  type CostUpdateMode,
} from '../business.constants';

/**
 * Registro (pasos 3 y 4 de la app). Las reglas de negocio (largo del nombre,
 * NIT, mínimo una categoría y un método) se validan en el servicio para
 * devolver los códigos de la app (`businessNameTooShort`, `invalidTaxId`…).
 */
export class RegisterBusinessDto {
  @ApiPropertyOptional({
    description: 'UUID generado por la app (idempotencia)',
  })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ example: 'Illimani Store' })
  @IsString()
  @MaxLength(80)
  name: string;

  @ApiProperty({ enum: BUSINESS_TYPES })
  @IsIn(BUSINESS_TYPES)
  type: BusinessType;

  @ApiProperty({ enum: BOLIVIA_DEPARTMENTS })
  @IsIn(BOLIVIA_DEPARTMENTS)
  department: BoliviaDepartment;

  @ApiPropertyOptional({ example: 'Santa Cruz de la Sierra' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @ApiPropertyOptional({
    description: 'Archivo subido con POST /files?purpose=logo',
  })
  @IsOptional()
  @IsUUID()
  logoFileId?: string;

  @ApiPropertyOptional({ description: 'NIT (5 a 15 dígitos)' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  taxId?: string;

  @ApiProperty({ example: ['Ropa', 'Calzado'] })
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(60, { each: true })
  categoryNames: string[];

  @ApiProperty({
    enum: PAYMENT_METHOD_TYPES,
    isArray: true,
    example: ['cash', 'qr'],
  })
  @IsArray()
  @ArrayMaxSize(PAYMENT_METHOD_TYPES.length)
  @IsIn(PAYMENT_METHOD_TYPES, { each: true })
  paymentMethods: PaymentMethodType[];

  @ApiPropertyOptional({
    description: 'Nombre de la sucursal principal',
    default: 'Principal',
  })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  branchName?: string;
}

export class UpdateBusinessDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(80)
  name?: string;

  @ApiPropertyOptional({ enum: BUSINESS_TYPES })
  @IsOptional()
  @IsIn(BUSINESS_TYPES)
  type?: BusinessType;

  @ApiPropertyOptional({ enum: BOLIVIA_DEPARTMENTS })
  @IsOptional()
  @IsIn(BOLIVIA_DEPARTMENTS)
  department?: BoliviaDepartment;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  city?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'null quita el logo' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsUUID()
  logoFileId?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'null quita el NIT' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(20)
  taxId?: string | null;

  @ApiPropertyOptional({ description: 'URL del catálogo: /<slug>' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  slug?: string;
}

export class UpdateBusinessSettingsDto {
  @ApiPropertyOptional({ enum: COST_UPDATE_MODES })
  @IsOptional()
  @IsIn(COST_UPDATE_MODES)
  costUpdateMode?: CostUpdateMode;

  @ApiPropertyOptional({ minimum: 0, maximum: 365 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(365)
  returnWindowDays?: number;

  @ApiPropertyOptional({ minimum: 0 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100000)
  lowStockThreshold?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowSaleWithoutSession?: boolean;
}
