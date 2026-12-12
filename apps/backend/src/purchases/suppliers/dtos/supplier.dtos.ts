import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class SupplierInputDto {
  @ApiProperty({ example: 'Distribuidora Andina' })
  @IsString()
  @MaxLength(120)
  name: string;

  @ApiPropertyOptional({ example: '1234567019' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  nit?: string | null;

  @ApiPropertyOptional({ example: 'Rosa Quispe' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  contactName?: string | null;

  @ApiPropertyOptional({ example: '71234567' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}

export class CreateSupplierDto extends SupplierInputDto {
  @ApiPropertyOptional({ description: 'Id generado por la app' })
  @IsOptional()
  @IsUUID()
  id?: string;
}

export class UpdateSupplierDto extends PartialType(SupplierInputDto) {
  @ApiPropertyOptional({ description: 'false desactiva al proveedor' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class ListSuppliersQuery {
  @ApiPropertyOptional({ description: 'Nombre o NIT' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  includeInactive?: boolean;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 30, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
