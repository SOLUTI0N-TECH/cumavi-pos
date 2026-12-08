import { INestApplicationContext } from '@nestjs/common';
import { randomUUID } from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { CategoriesService } from '../../catalog/categories/categories.service';
import { BranchPricesService } from '../../catalog/products/branch-prices.service';
import { ProductImagesService } from '../../catalog/products/product-images.service';
import { ProductsService } from '../../catalog/products/products.service';
import { variantSku } from '../../catalog/products/sku';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import { TransfersService } from '../../inventory/transfers.service';

/** Catálogo compartido con la web (`cumavi-pos/packages/mock-catalog`). */
const MOCK_CATALOG_DIR = path.resolve(
  process.cwd(),
  '../cumavi-pos/packages/mock-catalog',
);

interface MockProduct {
  name: string;
  categoryId: string;
  price: number;
  description: string;
  images: Array<{ id: string; file: string }>;
  options: Array<{ name: string; values: string[] }>;
  variants: Array<{
    optionValues: Record<string, string>;
    stock: number;
    imageId?: string;
  }>;
  stock?: number;
}

interface MockStore {
  categories: Array<{ id: string; name: string }>;
  products: MockProduct[];
}

/** Costo de demo: 60 % del precio, redondeado a Bs. */
const demoCost = (price: number) => Math.round(price * 0.6);

/**
 * Carga los productos de Illimani Store con variantes, fotos, SKU y stock en
 * la sucursal principal; agrega un precio de sucursal en C2 y deja una
 * transferencia C1 → C2 enviada para probar la recepción.
 */
export async function seedDemoCatalog(
  app: INestApplicationContext,
  ctx: TenantContext,
  branches: { main: string; second: string },
): Promise<number> {
  const catalogFile = path.join(MOCK_CATALOG_DIR, 'catalog.json');
  if (!fs.existsSync(catalogFile)) {
    console.warn(`  Mock catalog not found at ${catalogFile}: no products`);
    return 0;
  }
  const store = (
    JSON.parse(fs.readFileSync(catalogFile, 'utf8')) as {
      stores: MockStore[];
    }
  ).stores[0];

  const categories = app.get(CategoriesService);
  const products = app.get(ProductsService);
  const images = app.get(ProductImagesService);
  const branchPrices = app.get(BranchPricesService);
  const transfers = app.get(TransfersService);

  const atMain: TenantContext = { ...ctx, branchId: branches.main };
  const categoryByName = new Map(
    (await categories.list(atMain, true)).map((c) => [c.name, c.id]),
  );
  const categoryId = (mockId: string) => {
    const name = store.categories.find((c) => c.id === mockId)?.name ?? '';
    return categoryByName.get(name)!;
  };

  const created: Array<{ id: string; variantIds: string[] }> = [];
  for (const mock of store.products) {
    const fileIdByImage = new Map<string, string>();
    for (const image of mock.images) {
      const file = path.join(MOCK_CATALOG_DIR, 'images', image.file);
      if (!fs.existsSync(file)) continue;
      const uploaded = await images.upload(atMain, {
        filename: image.file,
        mimetype: 'image/jpeg',
        buffer: fs.readFileSync(file),
        truncated: false,
      });
      fileIdByImage.set(image.id, uploaded.id);
    }

    const category = categoryId(mock.categoryId);
    const { sku } = await products.suggestSku(atMain, category);
    const hasVariants = mock.options.length > 0;
    const product = await products.create(atMain, {
      name: mock.name,
      categoryId: category,
      description: mock.description,
      salePrice: mock.price,
      costPrice: demoCost(mock.price),
      sku,
      imageFileIds: [...fileIdByImage.values()],
      stock: hasVariants ? undefined : (mock.stock ?? 0),
      options: mock.options,
      variants: mock.variants.map((variant) => ({
        optionValues: variant.optionValues,
        stock: variant.stock,
        sku: variantSku(sku, Object.values(variant.optionValues)),
        imageFileId: variant.imageId
          ? (fileIdByImage.get(variant.imageId) ?? null)
          : null,
      })),
    });
    created.push({
      id: product.id,
      variantIds: product.variants.map((v) => v.id),
    });
  }

  // Precio propio en Miraflores para el primer producto.
  if (created[0]) {
    const first = await products.get(atMain, created[0].id);
    await branchPrices.set(atMain, branches.second, [
      { productId: first.id, variantId: null, price: first.basePrice + 30 },
    ]);
  }

  // Transferencia enviada C1 → C2, para recibirla en Miraflores.
  const withStock = (await products.get(atMain, created[0].id)).variants
    .filter((v) => v.stock >= 2)
    .slice(0, 2);
  if (withStock.length) {
    const transfer = await transfers.create(atMain, {
      id: randomUUID(),
      toBranchId: branches.second,
      note: 'Reposición de demo',
      lines: withStock.map((v) => ({
        productId: created[0].id,
        variantId: v.id,
        quantity: 1,
      })),
    });
    await transfers.send(atMain, transfer.id);
  }
  return created.length;
}
