import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  ApiProperty,
  ApiPropertyOptional,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import {
  BusinessScoped,
  Ctx,
  RequirePermission,
} from '../../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { CategoriesService, CategoryDto } from './categories.service';

class CreateCategoryDto {
  @ApiProperty({ example: 'Calzado' })
  @IsString()
  @MaxLength(60)
  name: string;
}

class UpdateCategoryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isArchived?: boolean;
}

class ReorderCategoriesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids: string[];
}

@ApiTags('categories')
@Controller('categories')
@BusinessScoped()
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermission('product.view')
  @ApiQuery({ name: 'includeArchived', required: false, type: Boolean })
  list(
    @Ctx() ctx: TenantContext,
    @Query('includeArchived', new ParseBoolPipe({ optional: true }))
    includeArchived?: boolean,
  ): Promise<CategoryDto[]> {
    return this.categories.list(ctx, includeArchived ?? false);
  }

  @Post()
  @RequirePermission('category.manage')
  create(
    @Ctx() ctx: TenantContext,
    @Body() dto: CreateCategoryDto,
  ): Promise<CategoryDto> {
    return this.categories.create(ctx, dto.name);
  }

  /** Reordenar va antes de `:id` para que "order" no se tome como id. */
  @Put('order')
  @HttpCode(204)
  @RequirePermission('category.manage')
  reorder(
    @Ctx() ctx: TenantContext,
    @Body() dto: ReorderCategoriesDto,
  ): Promise<void> {
    return this.categories.reorder(ctx, dto.ids);
  }

  @Patch(':id')
  @RequirePermission('category.manage')
  update(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateCategoryDto,
  ): Promise<CategoryDto> {
    return this.categories.update(ctx, id, dto);
  }
}
