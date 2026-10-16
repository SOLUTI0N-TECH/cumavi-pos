import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import sharp from 'sharp';
import { DataSource } from 'typeorm';
import { Api, RequestOptions } from '../setup/api';
import { Fixtures, OwnerWithBusiness } from '../setup/fixtures';
import { createTestApp } from '../setup/test-app';

describe('Catalog (B2)', () => {
  let app: NestFastifyApplication;
  let api: Api;
  let db: DataSource;
  let fixtures: Fixtures;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
    db = app.get(DataSource);
    fixtures = new Fixtures(api, db);
  });

  afterAll(async () => {
    await app.close();
  });

  const as = (
    owner: OwnerWithBusiness,
    branchId = owner.mainBranchId,
    token = owner.token,
  ): RequestOptions => ({ token, businessId: owner.businessId, branchId });

  async function categoryIds(owner: OwnerWithBusiness) {
    const res = await api.get('/v1/categories', as(owner));
    return (res.body.data as Array<{ id: string; name: string }>).map(
      (c) => c.id,
    );
  }

  /** Zapatilla con Color (Rojo, Azul) × Talla (38, 40); 3 en rojo/38. */
  function shoeBody(
    categoryId: string,
    overrides: Record<string, unknown> = {},
  ) {
    const tag = randomUUID().slice(0, 4).toUpperCase();
    return {
      name: 'Zapatillas urbanas',
      categoryId,
      salePrice: 450,
      costPrice: 280,
      sku: `CAL-${tag}`,
      options: [
        { name: 'Color', values: ['Rojo', 'Azul'] },
        { name: 'Talla', values: ['38', '40'] },
      ],
      variants: [
        {
          optionValues: { Color: 'Rojo', Talla: '38' },
          sku: `CAL-${tag}-ROJ-38`,
          barcode: `777${tag}0001`,
          stock: 3,
        },
        { optionValues: { Color: 'Azul', Talla: '40' }, price: 480 },
      ],
      ...overrides,
    };
  }

  async function createProduct(
    owner: OwnerWithBusiness,
    body: Record<string, unknown>,
  ) {
    const res = await api.post('/v1/products', body, as(owner));
    if (res.status !== 201) {
      throw new Error(`create product failed: ${JSON.stringify(res.body)}`);
    }
    return res.body.data;
  }

  async function pngBuffer(color = '#ff0000', size = 1600) {
    return sharp({
      create: { width: size, height: size / 2, channels: 3, background: color },
    })
      .png()
      .toBuffer();
  }

  describe('categories', () => {
    it('creates, rejects duplicates ignoring case and accents, and reorders', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const created = await api.post(
        '/v1/categories',
        { name: '  Electricidad ' },
        as(owner),
      );
      expect(created.status).toBe(201);
      expect(created.body.data).toMatchObject({
        name: 'Electricidad',
        sortOrder: 2,
        isArchived: false,
        productCount: 0,
      });

      for (const name of ['herramientas', 'Pínturas']) {
        const dup = await api.post('/v1/categories', { name }, as(owner));
        expect(dup.status).toBe(409);
        expect(dup.body.code).toBe('categoryNameTaken');
      }
      const short = await api.post('/v1/categories', { name: 'A' }, as(owner));
      expect(short.body.code).toBe('categoryNameInvalid');

      const ids = await categoryIds(owner);
      const foreign = await api.put(
        '/v1/categories/order',
        { ids: [...ids.slice(1), randomUUID()] },
        as(owner),
      );
      expect(foreign.status).toBe(404);
      expect(foreign.body.code).toBe('categoryNotFound');

      const reversed = [...ids].reverse();
      const ok = await api.put(
        '/v1/categories/order',
        { ids: reversed },
        as(owner),
      );
      expect(ok.status).toBe(204);
      expect(await categoryIds(owner)).toEqual(reversed);
    });

    it('archiving keeps products and blocks new ones (CAT-R3, CAT-R6)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const product = await createProduct(owner, {
        name: 'Martillo de uña',
        categoryId,
        salePrice: 60,
      });

      const archived = await api.patch(
        `/v1/categories/${categoryId}`,
        { isArchived: true },
        as(owner),
      );
      expect(archived.body.data).toMatchObject({
        isArchived: true,
        productCount: 1,
      });
      expect(await categoryIds(owner)).not.toContain(categoryId);

      const kept = await api.get(`/v1/products/${product.id}`, as(owner));
      expect(kept.body.data.category).toMatchObject({
        id: categoryId,
        isArchived: true,
      });

      const blocked = await api.post(
        '/v1/products',
        { name: 'Serrucho', categoryId, salePrice: 80 },
        as(owner),
      );
      expect(blocked.status).toBe(422);
      expect(blocked.body.code).toBe('categoryRequired');
    });
  });

  describe('products', () => {
    it('creates variants, codes and initial stock as movements', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const product = await createProduct(owner, shoeBody(categoryId));

      expect(product).toMatchObject({
        name: 'Zapatillas urbanas',
        hasVariants: true,
        salePrice: 450,
        costPrice: 280,
        stock: 3,
        stockLevel: 'low',
        options: [
          { name: 'Color', values: ['Rojo', 'Azul'] },
          { name: 'Talla', values: ['38', '40'] },
        ],
      });
      expect(product.variants.map((v: { key: string }) => v.key)).toEqual([
        'rojo/38',
        'rojo/40',
        'azul/38',
        'azul/40',
      ]);
      const azul40 = product.variants.find(
        (v: { key: string }) => v.key === 'azul/40',
      );
      expect(azul40).toMatchObject({ price: 480, variantPrice: 480, stock: 0 });

      const movements = await db.query(
        `SELECT type, delta, stock_after, variant_label FROM stock_movements WHERE product_id = $1`,
        [product.id],
      );
      expect(movements).toEqual([
        {
          type: 'initial',
          delta: 3,
          stock_after: 3,
          variant_label: 'Rojo · 38',
        },
      ]);
    });

    it('creates a simple product with a hidden default variant', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const product = await createProduct(owner, {
        name: 'Pintura látex blanca',
        categoryId,
        salePrice: 120.5,
        costPrice: 80,
        barcode: '7771234500017',
        stock: 12,
      });
      expect(product).toMatchObject({
        hasVariants: false,
        variants: [],
        stock: 12,
        stockLevel: 'healthy',
        barcode: '7771234500017',
        salePrice: 120.5,
      });
    });

    it('keeps codes unique across the business (PRO-R7)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const first = await createProduct(owner, shoeBody(categoryId));
      const barcode = first.variants[0].barcode as string;

      const taken = await api.post(
        '/v1/products',
        { name: 'Otro producto', categoryId, salePrice: 10, sku: barcode },
        as(owner),
      );
      expect(taken.status).toBe(409);
      expect(taken.body.code).toBe('productCodeTaken');
      expect(taken.body.details.productName).toBe('Zapatillas urbanas');

      const repeated = await api.post(
        '/v1/products',
        {
          name: 'Otro producto',
          categoryId,
          salePrice: 10,
          sku: 'AB-1',
          barcode: 'ab-1 ',
        },
        as(owner),
      );
      expect(repeated.status).toBe(422);
      expect(repeated.body.code).toBe('productCodeRepeated');

      const invalid = await api.post(
        '/v1/products',
        { name: 'Otro producto', categoryId, salePrice: 10, sku: 'ÑU' },
        as(owner),
      );
      expect(invalid.body.code).toBe('invalidSku');
    });

    it('finds a product by exact code', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const product = await createProduct(owner, shoeBody(categoryId));
      const rojo38 = product.variants[0];

      const byVariant = await api.get(
        `/v1/products/lookup?code=${encodeURIComponent(rojo38.sku.toLowerCase())}`,
        as(owner),
      );
      expect(byVariant.body.data.variantId).toBe(rojo38.id);
      expect(byVariant.body.data.product.id).toBe(product.id);

      const byProduct = await api.get(
        `/v1/products/lookup?code=${product.sku}`,
        as(owner),
      );
      expect(byProduct.body.data.variantId).toBeNull();

      const missing = await api.get(
        '/v1/products/lookup?code=NOPE-1',
        as(owner),
      );
      expect(missing.status).toBe(404);
      expect(missing.body.code).toBe('productCodeNotFound');
    });

    it('editing keeps variant ids and empties removed variants (PRO-R5)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const product = await createProduct(owner, shoeBody(categoryId));
      const byKey = Object.fromEntries(
        product.variants.map((v: { key: string; id: string }) => [v.key, v.id]),
      );

      const res = await api.put(
        `/v1/products/${product.id}`,
        {
          name: 'Zapatillas urbanas',
          categoryId,
          salePrice: 460,
          costPrice: 280,
          options: [
            { name: 'Color', values: ['Azul', 'Verde'] },
            { name: 'Talla', values: ['38', '40'] },
          ],
        },
        as(owner),
      );
      expect(res.status).toBe(200);
      const after = res.body.data;
      expect(after.salePrice).toBe(460);
      expect(after.stock).toBe(0);
      const afterKeys = Object.fromEntries(
        after.variants.map((v: { key: string; id: string }) => [v.key, v.id]),
      );
      expect(afterKeys['azul/38']).toBe(byKey['azul/38']);
      expect(afterKeys['verde/40']).toBeDefined();
      expect(afterKeys['rojo/38']).toBeUndefined();

      const [removed] = await db.query(
        `SELECT delta, reason, branch_id FROM stock_movements
         WHERE variant_id = $1 AND type = 'adjustment'`,
        [byKey['rojo/38']],
      );
      expect(removed).toEqual({
        delta: -3,
        reason: 'variant_removed',
        branch_id: owner.mainBranchId,
      });

      // El código de la variante quitada queda libre.
      const reuse = await api.post(
        '/v1/products',
        {
          name: 'Reuso de código',
          categoryId,
          salePrice: 10,
          sku: product.variants[0].sku,
        },
        as(owner),
      );
      expect(reuse.status).toBe(201);
    });

    it('applies branch prices only in that branch (PRO-R9)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const branchB = await fixtures.addBranch(owner);
      const product = await createProduct(owner, shoeBody(categoryId));
      const talla40 = product.variants.find(
        (v: { key: string }) => v.key === 'rojo/40',
      );

      const set = await api.put(
        `/v1/branches/${branchB}/prices`,
        {
          items: [{ productId: product.id, variantId: talla40.id, price: 499 }],
        },
        as(owner),
      );
      expect(set.status).toBe(204);

      const inB = await api.get(
        `/v1/products/${product.id}`,
        as(owner, branchB),
      );
      const inA = await api.get(`/v1/products/${product.id}`, as(owner));
      const priceOf = (res: typeof inA, key: string) =>
        res.body.data.variants.find((v: { key: string }) => v.key === key)
          .price;
      expect(priceOf(inB, 'rojo/40')).toBe(499);
      expect(priceOf(inB, 'rojo/38')).toBe(450);
      expect(priceOf(inA, 'rojo/40')).toBe(450);

      await api.put(
        `/v1/branches/${branchB}/prices`,
        {
          items: [
            { productId: product.id, variantId: talla40.id, price: null },
          ],
        },
        as(owner),
      );
      const cleared = await api.get(
        `/v1/products/${product.id}`,
        as(owner, branchB),
      );
      expect(priceOf(cleared, 'rojo/40')).toBe(450);
    });

    it('never sends the cost without product.view_cost (PRO-R12)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      await createProduct(owner, shoeBody(categoryId));
      const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
        owner.mainBranchId,
      ]);

      const list = await api.get(
        '/v1/products',
        as(owner, owner.mainBranchId, cashier),
      );
      expect(list.status).toBe(200);
      const text = JSON.stringify(list.body.data);
      expect(text).not.toContain('costPrice');

      const create = await api.post(
        '/v1/products',
        { name: 'Sin permiso', categoryId, salePrice: 10 },
        as(owner, owner.mainBranchId, cashier),
      );
      expect(create.status).toBe(403);
    });

    it('searches like the app and filters by stock level', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const shoe = await createProduct(owner, shoeBody(categoryId));
      const paint = await createProduct(owner, {
        name: 'Pintura Látex',
        categoryId,
        salePrice: 100,
        stock: 50,
      });

      const search = async (q: string) =>
        (
          await api.get(`/v1/products?q=${encodeURIComponent(q)}`, as(owner))
        ).body.data.items.map((p: { id: string }) => p.id);

      expect(await search('latex')).toEqual([paint.id]);
      expect(await search('AZUL')).toEqual([shoe.id]);
      expect(await search(shoe.variants[0].sku.slice(0, 6))).toEqual([shoe.id]);
      expect(await search('herramientas')).toEqual([paint.id, shoe.id]);

      const low = await api.get(
        '/v1/products?stockLevel=low,outOfStock',
        as(owner),
      );
      expect(low.body.data.items.map((p: { id: string }) => p.id)).toEqual([
        shoe.id,
      ]);
      const lowStock = await api.get('/v1/products/low-stock', as(owner));
      expect(lowStock.body.data.items[0].id).toBe(shoe.id);

      await api.patch(
        `/v1/products/${paint.id}`,
        { showOnline: false },
        as(owner),
      );
      const online = await api.get('/v1/products?showOnline=true', as(owner));
      expect(online.body.data.items.map((p: { id: string }) => p.id)).toEqual([
        shoe.id,
      ]);
      const hidden = await api.get('/v1/products?showOnline=false', as(owner));
      expect(hidden.body.data.total).toBe(1);
    });

    it('archives with product.archive only (PRO-R13)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const product = await createProduct(owner, shoeBody(categoryId));
      const manager = await fixtures.addMember(
        owner.businessId,
        'branch_manager',
        [owner.mainBranchId],
      );

      const denied = await api.patch(
        `/v1/products/${product.id}`,
        { isActive: false },
        as(owner, owner.mainBranchId, manager),
      );
      expect(denied.status).toBe(403);
      expect(denied.body.code).toBe('permissionDenied');

      const archived = await api.patch(
        `/v1/products/${product.id}`,
        { isActive: false },
        as(owner),
      );
      expect(archived.body.data.isActive).toBe(false);
      const list = await api.get('/v1/products', as(owner));
      expect(list.body.data.total).toBe(0);
      const all = await api.get('/v1/products?includeArchived=true', as(owner));
      expect(all.body.data.total).toBe(1);
    });

    it('suggests the next SKU of the category', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const first = await api.get(
        `/v1/products/suggest-sku?categoryId=${categoryId}`,
        as(owner),
      );
      expect(first.body.data.sku).toBe('HER-001');
      await createProduct(owner, {
        name: 'Taladro',
        categoryId,
        salePrice: 900,
        sku: 'HER-001',
      });
      const second = await api.get(
        `/v1/products/suggest-sku?categoryId=${categoryId}`,
        as(owner),
      );
      expect(second.body.data.sku).toBe('HER-002');
    });

    it('is idempotent by client id and Idempotency-Key', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const body = {
        id: randomUUID(),
        name: 'Llave inglesa',
        categoryId,
        salePrice: 55,
        stock: 4,
      };
      const key = randomUUID();
      const first = await api.post('/v1/products', body, {
        ...as(owner),
        idempotencyKey: key,
      });
      const again = await api.post('/v1/products', body, {
        ...as(owner),
        idempotencyKey: key,
      });
      expect(first.status).toBe(201);
      expect(again.body.data.id).toBe(first.body.data.id);
      const [{ count }] = await db.query(
        `SELECT COUNT(*)::int AS count FROM stock_movements WHERE product_id = $1`,
        [body.id],
      );
      expect(count).toBe(1);
    });
  });

  describe('images', () => {
    it('resizes, makes a thumbnail and caps photos at 10 (PRO-R11)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const [categoryId] = await categoryIds(owner);
      const uploaded = await api.upload(
        '/v1/products/images',
        {
          buffer: await pngBuffer(),
          filename: 'foto.png',
          mimeType: 'image/png',
        },
        as(owner),
      );
      expect(uploaded.status).toBe(201);
      expect(uploaded.body.data).toMatchObject({
        mimeType: 'image/webp',
        width: 1280,
        height: 640,
        thumbUrl: expect.stringContaining('_thumb.webp'),
      });

      const fileIds = [uploaded.body.data.id as string];
      for (let i = 1; i < 10; i++) {
        const res = await api.upload(
          '/v1/products/images',
          {
            buffer: await pngBuffer('#0000ff', 64),
            filename: `f${i}.png`,
            mimeType: 'image/png',
          },
          as(owner),
        );
        fileIds.push(res.body.data.id);
      }
      const product = await createProduct(owner, {
        ...shoeBody(categoryId),
        imageFileIds: fileIds,
        variants: [
          {
            optionValues: { Color: 'Rojo', Talla: '38' },
            imageFileId: fileIds[0],
          },
        ],
      });
      expect(product.images).toHaveLength(10);
      expect(product.variants[0].imageId).toBe(product.images[0].id);

      const eleventh = await api.upload(
        `/v1/products/${product.id}/images`,
        {
          buffer: await pngBuffer(),
          filename: 'extra.png',
          mimeType: 'image/png',
        },
        as(owner),
      );
      expect(eleventh.status).toBe(422);
      expect(eleventh.body.code).toBe('tooManyImages');

      const removed = await api.delete(
        `/v1/products/${product.id}/images/${product.images[0].id}`,
        as(owner),
      );
      expect(removed.body.data.images).toHaveLength(9);
      expect(removed.body.data.variants[0].imageId).toBeNull();

      const order = [...removed.body.data.images]
        .reverse()
        .map((i: { id: string }) => i.id);
      const reordered = await api.put(
        `/v1/products/${product.id}/images/order`,
        { ids: order },
        as(owner),
      );
      expect(
        reordered.body.data.images.map((i: { id: string }) => i.id),
      ).toEqual(order);
    });
  });
});
