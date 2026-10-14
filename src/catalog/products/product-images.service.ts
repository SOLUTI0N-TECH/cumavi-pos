import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { notFound, unprocessable } from '../../common/errors/app-error';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import type { BufferedFile, FileDto } from '../../files/files.service';
import { FilesService } from '../../files/files.service';
import { ProductImage } from '../entities/product-image.entity';
import { ProductDto } from './product-reader.service';
import { MAX_PRODUCT_IMAGES } from './product-rules';
import { ProductsService } from './products.service';

/** Fotos de productos (PRO-R11): máximo 10, la primera es la principal. */
@Injectable()
export class ProductImagesService {
  constructor(
    @InjectRepository(ProductImage)
    private readonly images: Repository<ProductImage>,
    private readonly products: ProductsService,
    private readonly files: FilesService,
  ) {}

  /** Sube una foto del negocio sin producto (formulario de alta). */
  async upload(
    ctx: TenantContext,
    file: BufferedFile | undefined,
  ): Promise<FileDto> {
    const stored = await this.files.uploadImage({
      file,
      ownerUserId: ctx.userId,
      businessId: ctx.businessId,
      purpose: 'product_image',
      process: true,
    });
    return this.files.toDto(stored);
  }

  /** Sube y agrega al final de las fotos del producto. */
  @Transactional()
  async add(
    ctx: TenantContext,
    productId: string,
    file: BufferedFile | undefined,
  ): Promise<ProductDto> {
    await this.products.findOwned(ctx, productId);
    const count = await this.images.count({ where: { product_id: productId } });
    if (count >= MAX_PRODUCT_IMAGES) {
      throw unprocessable(
        'tooManyImages',
        `At most ${MAX_PRODUCT_IMAGES} photos`,
      );
    }
    const uploaded = await this.upload(ctx, file);
    await this.products.attachImages(ctx, productId, [uploaded.id]);
    return this.products.get(ctx, productId);
  }

  /** Nuevo orden con todas las fotos del producto (ids de `images[].id`). */
  @Transactional()
  async reorder(
    ctx: TenantContext,
    productId: string,
    ids: string[],
  ): Promise<ProductDto> {
    await this.products.findOwned(ctx, productId);
    const current = await this.images.find({
      where: { product_id: productId },
    });
    const known = new Set(current.map((i) => i.id));
    if (
      ids.length !== current.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !known.has(id))
    ) {
      throw unprocessable(
        'validationFailed',
        'Send every photo of the product exactly once',
      );
    }
    for (const [position, id] of ids.entries()) {
      await this.images.update(id, { position });
    }
    return this.products.get(ctx, productId);
  }

  /** Quita la foto; las variantes que la usaban quedan sin foto. */
  @Transactional()
  async remove(
    ctx: TenantContext,
    productId: string,
    imageId: string,
  ): Promise<ProductDto> {
    await this.products.findOwned(ctx, productId);
    const image = await this.images.findOne({
      where: { id: imageId, product_id: productId },
    });
    if (!image) {
      throw notFound('imageNotFound', 'Photo not found', { imageId });
    }
    await this.images.delete(image.id);
    await this.images.query(
      `UPDATE product_images i SET position = o.position - 1
       FROM (
         SELECT id, ROW_NUMBER() OVER (ORDER BY position) AS position
         FROM product_images WHERE product_id = $1
       ) o
       WHERE i.id = o.id`,
      [productId],
    );
    return this.products.get(ctx, productId);
  }
}
