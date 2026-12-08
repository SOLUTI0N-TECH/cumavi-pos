import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessModule } from '../business/business.module';
import { StockModule } from '../inventory/stock.module';
import { CategoriesController } from './categories/categories.controller';
import { CategoriesService } from './categories/categories.service';
import { BranchPriceOverride } from './entities/branch-price-override.entity';
import { Category } from './entities/category.entity';
import { ProductCode } from './entities/product-code.entity';
import { ProductImage } from './entities/product-image.entity';
import { ProductOptionValue } from './entities/product-option-value.entity';
import { ProductOption } from './entities/product-option.entity';
import { ProductVariantValue } from './entities/product-variant-value.entity';
import { ProductVariant } from './entities/product-variant.entity';
import { Product } from './entities/product.entity';
import { BranchPricesService } from './products/branch-prices.service';
import { PricingService } from './products/pricing.service';
import { ProductImagesService } from './products/product-images.service';
import { ProductReader } from './products/product-reader.service';
import { ProductsController } from './products/products.controller';
import { ProductsService } from './products/products.service';

/** Categorías, productos, variantes, códigos, fotos y precios (B2). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Category,
      Product,
      ProductOption,
      ProductOptionValue,
      ProductVariant,
      ProductVariantValue,
      ProductCode,
      ProductImage,
      BranchPriceOverride,
    ]),
    BusinessModule,
    StockModule,
  ],
  controllers: [CategoriesController, ProductsController],
  providers: [
    CategoriesService,
    ProductsService,
    ProductReader,
    PricingService,
    ProductImagesService,
    BranchPricesService,
  ],
  exports: [ProductsService, ProductReader, PricingService],
})
export class CatalogModule {}
