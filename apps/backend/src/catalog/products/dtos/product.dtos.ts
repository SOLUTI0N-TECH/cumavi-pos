import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { PaginationDto } from '../../../common/dtos/pagination.dto';

const MONEY = { maxDecimalPlaces: 2 };

export class ProductOptionDto {
  @ApiProperty({ example: 'Color' })
  @IsString()
  @MaxLength(40)
  name: string;

  @ApiProperty({ example: ['Rojo', 'Azul'] })
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  values: string[];
}

export class ProductVariantInputDto {
  @ApiProperty({ example: { Color: 'Rojo', Talla: '40' } })
  @IsObject()
  optionValues: Record<string, string>;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Precio propio; null = el del producto',
  })
  @IsOptional()
  @IsNumber(MONEY)
  price?: number | null;

  @ApiPropertyOptional({ description: 'Por defecto, el costo del producto' })
  @IsOptional()
  @IsNumber(MONEY)
  costPrice?: number;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sku?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  barcode?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Archivo de una de las fotos del producto',
  })
  @IsOptional()
  @IsUUID()
  imageFileId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({
    description: 'Solo al crear: stock inicial en la sucursal activa',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;
}

/** Cuerpo de `PUT /products/:id` (reemplaza todo menos fotos y stock). */
export class ProductInputDto {
  @ApiProperty({ example: 'Zapatillas urbanas' })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiProperty()
  @IsUUID()
  categoryId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 450 })
  @IsNumber(MONEY)
  salePrice: number;

  @ApiPropertyOptional({ example: 280 })
  @IsOptional()
  @IsNumber(MONEY)
  costPrice?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnline?: boolean;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  sku?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  barcode?: string | null;

  @ApiPropertyOptional({ type: [ProductOptionDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProductOptionDto)
  options?: ProductOptionDto[];

  @ApiPropertyOptional({
    type: [ProductVariantInputDto],
    description:
      'Datos por combinación; las combinaciones no enviadas se crean con los valores del producto',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(250)
  @ValidateNested({ each: true })
  @Type(() => ProductVariantInputDto)
  variants?: ProductVariantInputDto[];

  @ApiPropertyOptional({
    description:
      'Al pasar de simple a con variantes: clave de la variante que recibe el stock de la variante por defecto (PRO-R6)',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  defaultStockTo?: string;
}

/** Cuerpo de `POST /products`. */
export class CreateProductDto extends ProductInputDto {
  @ApiPropertyOptional({ description: 'Id generado por la app (reintentos)' })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiPropertyOptional({
    type: [String],
    description: 'Fotos ya subidas con POST /products/images, en orden',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  imageFileIds?: string[];

  @ApiPropertyOptional({
    description: 'Producto simple: stock inicial en la sucursal activa',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  stock?: number;
}

export class PatchProductDto {
  @ApiPropertyOptional({ description: 'false = archivar (product.archive)' })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnline?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;
}

export const STOCK_LEVELS = ['healthy', 'low', 'outOfStock'] as const;
export type StockLevel = (typeof STOCK_LEVELS)[number];

const toList = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : value;

const toBool = ({ value }: { value: unknown }): unknown =>
  value === 'true' ? true : value === 'false' ? false : value;

export class ListProductsQuery extends PaginationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  categoryId?: string;

  @ApiPropertyOptional({
    description: 'Uno o varios separados por coma: healthy, low, outOfStock',
  })
  @IsOptional()
  @Transform(toList)
  @IsArray()
  @IsIn(STOCK_LEVELS, { each: true })
  stockLevel?: StockLevel[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  includeArchived?: boolean;

  @ApiPropertyOptional({
    description: 'Solo visibles (true) u ocultos en línea',
  })
  @IsOptional()
  @Transform(toBool)
  @IsBoolean()
  showOnline?: boolean;
}

export class LookupQuery {
  @ApiProperty({ example: 'CAL-001-ROJ-38' })
  @IsString()
  @MaxLength(60)
  code: string;
}

export class SuggestSkuQuery {
  @ApiProperty()
  @IsUUID()
  categoryId: string;
}

export class ReorderImagesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(10)
  @IsUUID('all', { each: true })
  ids: string[];
}

export class BranchPriceItemDto {
  @ApiProperty()
  @IsUUID()
  productId: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  variantId?: string | null;

  @ApiProperty({ nullable: true, description: 'null quita el precio' })
  @IsOptional()
  @IsNumber(MONEY)
  price: number | null;
}

export class SetBranchPricesDto {
  @ApiProperty({ type: [BranchPriceItemDto] })
  @IsArray()
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => BranchPriceItemDto)
  items: BranchPriceItemDto[];
}
