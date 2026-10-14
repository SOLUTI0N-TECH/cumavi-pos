import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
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

export class UpdateOnlineStoreDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isEnabled?: boolean;

  @ApiPropertyOptional({ maxLength: 80 })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  tagline?: string | null;

  @ApiPropertyOptional({
    description: 'Subida con POST /v1/files?purpose=banner',
  })
  @IsOptional()
  @IsUUID()
  bannerFileId?: string | null;

  @ApiPropertyOptional({ example: '76543210' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string | null;

  @ApiPropertyOptional({ description: 'Sucursal que despacha los envíos' })
  @IsOptional()
  @IsUUID()
  deliveryBranchId?: string | null;

  @ApiPropertyOptional({ maxLength: 200 })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  deliveryNote?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  acceptOutsideHours?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOutOfStock?: boolean;
}

export class PublicProductsQuery {
  @ApiPropertyOptional({ description: 'Sucursal para precio y stock' })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 48, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class PublicBranchQuery {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;
}
