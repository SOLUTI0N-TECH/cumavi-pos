import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  BOLIVIA_DEPARTMENTS,
  type BoliviaDepartment,
} from '../business.constants';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export class OpeningHourDto {
  @ApiProperty({
    minimum: 1,
    maximum: 7,
    description: '1 = lunes … 7 = domingo',
  })
  @IsInt()
  @Min(1)
  @Max(7)
  weekday: number;

  @ApiProperty({ example: '09:00' })
  @Matches(TIME_PATTERN)
  opens: string;

  @ApiProperty({ example: '20:00' })
  @Matches(TIME_PATTERN)
  closes: string;
}

export class SetOpeningHoursDto {
  @ApiProperty({ type: [OpeningHourDto] })
  @IsArray()
  @ArrayMaxSize(28)
  @ValidateNested({ each: true })
  @Type(() => OpeningHourDto)
  hours: OpeningHourDto[];
}

class BranchFieldsDto {
  @ApiPropertyOptional({ enum: BOLIVIA_DEPARTMENTS, nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsIn(BOLIVIA_DEPARTMENTS)
  department?: BoliviaDepartment | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  city?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(80)
  zone?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(200)
  address?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsLatitude()
  lat?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsLongitude()
  lng?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(20)
  phone?: string | null;

  @ApiPropertyOptional({ nullable: true, description: 'Celular boliviano' })
  @IsOptional()
  @ValidateIf((_, value) => value !== null)
  @IsString()
  @MaxLength(20)
  whatsapp?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  sellsOnline?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  pickupEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  deliveryEnabled?: boolean;
}

export class CreateBranchDto extends BranchFieldsDto {
  @ApiProperty({ example: 'Equipetrol' })
  @IsString()
  @MaxLength(60)
  name: string;

  @ApiPropertyOptional({
    description: 'Código corto; si falta se genera (C2, C3…)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(6)
  code?: string;
}

export class UpdateBranchDto extends BranchFieldsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(6)
  code?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ description: 'Marcar como sucursal principal' })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}

export class CreateCashRegisterDto {
  @ApiProperty({ example: 'Caja 2' })
  @IsString()
  @MaxLength(40)
  name: string;
}

export class UpdateCashRegisterDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
