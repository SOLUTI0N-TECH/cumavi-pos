import { MigrationInterface, QueryRunner } from 'typeorm';

export class CatalogInventory1792002069908 implements MigrationInterface {
  name = 'CatalogInventory1792002069908';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Búsqueda de productos por subcadena (ver Product.search_text).
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS pg_trgm`);
    await queryRunner.query(
      `CREATE TABLE "product_option_values" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "option_id" uuid NOT NULL, "value" character varying(40) NOT NULL, "position" smallint NOT NULL, CONSTRAINT "UQ_product_option_values_option_position" UNIQUE ("option_id", "position"), CONSTRAINT "PK_c5ddd425048b2df1a76cb9d5226" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_options" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "product_id" uuid NOT NULL, "name" character varying(40) NOT NULL, "position" smallint NOT NULL, CONSTRAINT "UQ_product_options_product_position" UNIQUE ("product_id", "position"), CONSTRAINT "PK_3916b02fb43aa725f8167c718e4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "products" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "category_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "slug" character varying(80) NOT NULL, "description" text NOT NULL DEFAULT '', "base_price" numeric(12,2) NOT NULL, "default_cost" numeric(12,2) NOT NULL DEFAULT '0', "has_variants" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "show_online" boolean NOT NULL DEFAULT true, "search_text" text NOT NULL DEFAULT '', "created_by" uuid, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_products_business_slug" UNIQUE ("business_id", "slug"), CONSTRAINT "CHK_products_default_cost" CHECK (default_cost >= 0), CONSTRAINT "CHK_products_base_price" CHECK (base_price > 0), CONSTRAINT "PK_0806c755e0aca124e67c0cf6d7d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_business_created" ON "products" ("business_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_business_category" ON "products" ("business_id", "category_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_images" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "product_id" uuid NOT NULL, "file_id" uuid NOT NULL, "position" smallint NOT NULL, CONSTRAINT "PK_1974264ea7265989af8392f63a1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_product_images_product" ON "product_images" ("product_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_variant_values" ("variant_id" uuid NOT NULL, "option_id" uuid NOT NULL, "option_value_id" uuid NOT NULL, CONSTRAINT "PK_f5cd9568d4e7bfa928b685af4bf" PRIMARY KEY ("variant_id", "option_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "product_variants" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "product_id" uuid NOT NULL, "key" character varying(200) NOT NULL, "label" character varying(200) NOT NULL DEFAULT '', "is_default" boolean NOT NULL DEFAULT false, "price" numeric(12,2), "cost" numeric(12,2) NOT NULL DEFAULT '0', "image_id" uuid, "position" integer NOT NULL DEFAULT '0', "is_active" boolean NOT NULL DEFAULT true, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_product_variants_cost" CHECK (cost >= 0), CONSTRAINT "CHK_product_variants_price" CHECK (price IS NULL OR price > 0), CONSTRAINT "PK_281e3f2c55652d6a22c0aa59fd7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_product_variants_business" ON "product_variants" ("business_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_product_variants_product_default" ON "product_variants" ("product_id") WHERE is_default AND deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_product_variants_product_key" ON "product_variants" ("product_id", "key") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_transfer_lines" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "transfer_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "product_id" uuid NOT NULL, "product_name" character varying(120) NOT NULL, "variant_label" character varying(200), "quantity_sent" integer NOT NULL, "quantity_received" integer, CONSTRAINT "UQ_stock_transfer_lines_variant" UNIQUE ("transfer_id", "variant_id"), CONSTRAINT "CHK_stock_transfer_lines_received" CHECK (quantity_received IS NULL OR (quantity_received >= 0 AND quantity_received <= quantity_sent)), CONSTRAINT "CHK_stock_transfer_lines_sent" CHECK (quantity_sent > 0), CONSTRAINT "PK_471b427d94a3f10ca3bcd9de9ef" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_transfers" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "number" integer NOT NULL, "from_branch_id" uuid NOT NULL, "to_branch_id" uuid NOT NULL, "status" character varying(12) NOT NULL DEFAULT 'draft', "note" text, "created_by" uuid NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE, "sent_by" uuid, "received_at" TIMESTAMP WITH TIME ZONE, "received_by" uuid, CONSTRAINT "UQ_stock_transfers_business_number" UNIQUE ("business_id", "number"), CONSTRAINT "CHK_stock_transfers_status" CHECK (status IN ('draft', 'sent', 'received', 'cancelled')), CONSTRAINT "CHK_stock_transfers_branches" CHECK (from_branch_id <> to_branch_id), CONSTRAINT "PK_ef738a3a4a578c7f1802c1bb50a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_movements" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "product_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "batch_id" uuid, "delta" integer NOT NULL, "stock_after" integer NOT NULL, "type" character varying(20) NOT NULL, "reason" character varying(20), "note" text, "unit_cost" numeric(12,2), "source_type" character varying(20) NOT NULL, "source_id" uuid, "product_name" character varying(120) NOT NULL, "variant_label" character varying(200), "user_id" uuid NOT NULL, "user_name" character varying(120) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_stock_movements_reason" CHECK (reason IS NULL OR reason IN ('count', 'damage', 'loss', 'other', 'variant_removed')), CONSTRAINT "CHK_stock_movements_type" CHECK (type IN ('initial', 'purchase', 'adjustment', 'sale', 'cancellation', 'return', 'transfer_out', 'transfer_in')), CONSTRAINT "CHK_stock_movements_stock_after" CHECK (stock_after >= 0), CONSTRAINT "CHK_stock_movements_delta" CHECK (delta <> 0), CONSTRAINT "PK_57a26b190618550d8e65fb860e7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stock_movements_source" ON "stock_movements" ("source_type", "source_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stock_movements_product_created" ON "stock_movements" ("product_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stock_movements_variant_created" ON "stock_movements" ("variant_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stock_movements_branch_created" ON "stock_movements" ("business_id", "branch_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "stock_batches" ("id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "kind" character varying(15) NOT NULL, "supplier_name" character varying(120), "note" text, "user_id" uuid NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_stock_batches_kind" CHECK (kind IN ('receipt', 'adjustment')), CONSTRAINT "PK_85b4f081f5a5c69009675db8b1f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_stock_batches_branch" ON "stock_batches" ("business_id", "branch_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "branch_stock" ("branch_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "business_id" uuid NOT NULL, "product_id" uuid NOT NULL, "quantity" integer NOT NULL DEFAULT '0', "min_stock" integer, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_branch_stock_min" CHECK (min_stock IS NULL OR min_stock >= 0), CONSTRAINT "CHK_branch_stock_quantity" CHECK (quantity >= 0), CONSTRAINT "PK_80ee2d1039215224333eb04a49f" PRIMARY KEY ("branch_id", "variant_id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_branch_stock_variant" ON "branch_stock" ("variant_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_branch_stock_product" ON "branch_stock" ("branch_id", "product_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "product_codes" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "code" character varying(32) NOT NULL, "kind" character varying(10) NOT NULL, "product_id" uuid NOT NULL, "variant_id" uuid, CONSTRAINT "UQ_product_codes_business_code" UNIQUE ("business_id", "code"), CONSTRAINT "CHK_product_codes_format" CHECK ((kind = 'sku' AND code ~ '^[A-Z0-9._-]{2,32}$') OR (kind = 'barcode' AND code ~ '^[A-Z0-9./-]{4,32}$')), CONSTRAINT "CHK_product_codes_kind" CHECK (kind IN ('sku', 'barcode')), CONSTRAINT "PK_41cf4f58f2cb03d76aed3c450a4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_product_codes_variant_kind" ON "product_codes" ("variant_id", "kind") WHERE variant_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_product_codes_product_kind" ON "product_codes" ("product_id", "kind") WHERE variant_id IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "branch_price_overrides" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "product_id" uuid NOT NULL, "variant_id" uuid, "price" numeric(12,2) NOT NULL, CONSTRAINT "CHK_branch_prices_price" CHECK (price > 0), CONSTRAINT "PK_a3342ef702cebb61cdb67b530f7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_branch_prices_branch_variant" ON "branch_price_overrides" ("branch_id", "variant_id") WHERE variant_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_branch_prices_branch_product" ON "branch_price_overrides" ("branch_id", "product_id") WHERE variant_id IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" ADD "thumb_storage_key" character varying(500)`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_option_values" ADD CONSTRAINT "FK_product_option_values_option" FOREIGN KEY ("option_id") REFERENCES "product_options"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_options" ADD CONSTRAINT "FK_product_options_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_products_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" ADD CONSTRAINT "FK_products_category" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" ADD CONSTRAINT "FK_product_images_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" ADD CONSTRAINT "FK_product_images_file" FOREIGN KEY ("file_id") REFERENCES "files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_values" ADD CONSTRAINT "FK_product_variant_values_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_values" ADD CONSTRAINT "FK_product_variant_values_option" FOREIGN KEY ("option_id") REFERENCES "product_options"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_values" ADD CONSTRAINT "FK_product_variant_values_value" FOREIGN KEY ("option_value_id") REFERENCES "product_option_values"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variants" ADD CONSTRAINT "FK_product_variants_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variants" ADD CONSTRAINT "FK_product_variants_image" FOREIGN KEY ("image_id") REFERENCES "product_images"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_lines" ADD CONSTRAINT "FK_stock_transfer_lines_transfer" FOREIGN KEY ("transfer_id") REFERENCES "stock_transfers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_lines" ADD CONSTRAINT "FK_stock_transfer_lines_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_stock_transfers_from_branch" FOREIGN KEY ("from_branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" ADD CONSTRAINT "FK_stock_transfers_to_branch" FOREIGN KEY ("to_branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_stock" ADD CONSTRAINT "FK_branch_stock_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_stock" ADD CONSTRAINT "FK_branch_stock_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_codes" ADD CONSTRAINT "FK_product_codes_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_codes" ADD CONSTRAINT "FK_product_codes_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_price_overrides" ADD CONSTRAINT "FK_branch_prices_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_price_overrides" ADD CONSTRAINT "FK_branch_prices_product" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_price_overrides" ADD CONSTRAINT "FK_branch_prices_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_products_search_trgm" ON "products" USING gin ("search_text" gin_trgm_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_products_search_trgm"`);
    await queryRunner.query(
      `ALTER TABLE "branch_price_overrides" DROP CONSTRAINT "FK_branch_prices_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_price_overrides" DROP CONSTRAINT "FK_branch_prices_product"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_price_overrides" DROP CONSTRAINT "FK_branch_prices_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_codes" DROP CONSTRAINT "FK_product_codes_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_codes" DROP CONSTRAINT "FK_product_codes_product"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_stock" DROP CONSTRAINT "FK_branch_stock_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_stock" DROP CONSTRAINT "FK_branch_stock_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_stock_transfers_to_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfers" DROP CONSTRAINT "FK_stock_transfers_from_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_lines" DROP CONSTRAINT "FK_stock_transfer_lines_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_transfer_lines" DROP CONSTRAINT "FK_stock_transfer_lines_transfer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variants" DROP CONSTRAINT "FK_product_variants_image"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variants" DROP CONSTRAINT "FK_product_variants_product"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_values" DROP CONSTRAINT "FK_product_variant_values_value"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_values" DROP CONSTRAINT "FK_product_variant_values_option"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_variant_values" DROP CONSTRAINT "FK_product_variant_values_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" DROP CONSTRAINT "FK_product_images_file"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_images" DROP CONSTRAINT "FK_product_images_product"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_products_category"`,
    );
    await queryRunner.query(
      `ALTER TABLE "products" DROP CONSTRAINT "FK_products_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_options" DROP CONSTRAINT "FK_product_options_product"`,
    );
    await queryRunner.query(
      `ALTER TABLE "product_option_values" DROP CONSTRAINT "FK_product_option_values_option"`,
    );
    await queryRunner.query(
      `ALTER TABLE "files" DROP COLUMN "thumb_storage_key"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_branch_prices_branch_product"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_branch_prices_branch_variant"`,
    );
    await queryRunner.query(`DROP TABLE "branch_price_overrides"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_product_codes_product_kind"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_product_codes_variant_kind"`,
    );
    await queryRunner.query(`DROP TABLE "product_codes"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_branch_stock_product"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_branch_stock_variant"`);
    await queryRunner.query(`DROP TABLE "branch_stock"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_stock_batches_branch"`);
    await queryRunner.query(`DROP TABLE "stock_batches"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_stock_movements_branch_created"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_stock_movements_variant_created"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_stock_movements_product_created"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_stock_movements_source"`);
    await queryRunner.query(`DROP TABLE "stock_movements"`);
    await queryRunner.query(`DROP TABLE "stock_transfers"`);
    await queryRunner.query(`DROP TABLE "stock_transfer_lines"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_product_variants_product_key"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."UQ_product_variants_product_default"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_product_variants_business"`,
    );
    await queryRunner.query(`DROP TABLE "product_variants"`);
    await queryRunner.query(`DROP TABLE "product_variant_values"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_product_images_product"`);
    await queryRunner.query(`DROP TABLE "product_images"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_products_business_category"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_products_business_created"`,
    );
    await queryRunner.query(`DROP TABLE "products"`);
    await queryRunner.query(`DROP TABLE "product_options"`);
    await queryRunner.query(`DROP TABLE "product_option_values"`);
  }
}
