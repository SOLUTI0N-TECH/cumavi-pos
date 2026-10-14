import { MigrationInterface, QueryRunner } from 'typeorm';

export class StoreOrders1792011037853 implements MigrationInterface {
  name = 'StoreOrders1792011037853';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "online_stores" ("business_id" uuid NOT NULL, "is_enabled" boolean NOT NULL DEFAULT false, "tagline" character varying(80), "banner_file_id" uuid, "whatsapp" character varying(15), "delivery_branch_id" uuid, "delivery_note" character varying(200), "accept_outside_hours" boolean NOT NULL DEFAULT true, "show_out_of_stock" boolean NOT NULL DEFAULT false, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_a2e5cfe690c06bd5aafeeee3418" PRIMARY KEY ("business_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "order_lines" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "position" integer NOT NULL, "product_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "product_name" character varying(120) NOT NULL, "variant_label" character varying(120), "unit_price" numeric(12,2) NOT NULL, "quantity" integer NOT NULL, "line_total" numeric(12,2) NOT NULL, CONSTRAINT "CHK_order_lines_quantity" CHECK (quantity > 0), CONSTRAINT "PK_627dcd7f1d707de4df241b2da6b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_order_lines_order_position" ON "order_lines" ("order_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "orders" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "number" integer NOT NULL, "status" character varying(12) NOT NULL DEFAULT 'new', "fulfillment" character varying(10) NOT NULL, "customer_name" character varying(120) NOT NULL, "customer_phone_e164" character varying(15) NOT NULL, "delivery_address" character varying(200), "customer_note" character varying(200), "customer_id" uuid, "payment_method_id" uuid NOT NULL, "payment_method_name" character varying(40) NOT NULL, "payment_method_type" character varying(15) NOT NULL, "subtotal" numeric(12,2) NOT NULL, "delivery_fee" numeric(12,2) NOT NULL DEFAULT '0', "total" numeric(12,2) NOT NULL, "public_token" character varying(32) NOT NULL, "ip_hash" character varying(64), "source" character varying(20) NOT NULL DEFAULT 'web', "sale_id" uuid, "cancel_reason" text, CONSTRAINT "CHK_orders_amounts" CHECK (delivery_fee >= 0 AND total >= 0), CONSTRAINT "CHK_orders_fulfillment" CHECK (fulfillment IN ('pickup', 'delivery')), CONSTRAINT "CHK_orders_status" CHECK (status IN ('new', 'confirmed', 'ready', 'delivered', 'cancelled')), CONSTRAINT "PK_710e2d4957aa5878dfe94e4ac2f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_phone_created" ON "orders" ("customer_phone_e164", "created_at") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_orders_branch_status" ON "orders" ("branch_id", "status", "created_at") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_orders_public_token" ON "orders" ("public_token") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_orders_business_number" ON "orders" ("business_id", "number") `,
    );
    await queryRunner.query(
      `CREATE TABLE "order_status_history" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "order_id" uuid NOT NULL, "from_status" character varying(12), "to_status" character varying(12) NOT NULL, "user_id" uuid, "user_name" character varying(120), "note" text, "is_edit" boolean NOT NULL DEFAULT false, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_e6c66d853f155531985fc4f6ec8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_order_status_history_order" ON "order_status_history" ("order_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "notifications" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid, "type" character varying(40) NOT NULL, "title" character varying(120) NOT NULL, "body" character varying(300) NOT NULL, "data" jsonb NOT NULL DEFAULT '{}', "read_at" TIMESTAMP WITH TIME ZONE, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_6a72c3c0f683f6462415e653c3a" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_notifications_user_read" ON "notifications" ("user_id", "read_at", "created_at") `,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD "delivery_fee" numeric(12,2) NOT NULL DEFAULT '0'`,
    );
    // TypeORM no compara la expresión de los CHECK: se recrea a mano.
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "CHK_sales_amounts"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "CHK_sales_amounts" CHECK (subtotal >= 0 AND discount_amount >= 0 AND discount_amount <= subtotal AND delivery_fee >= 0 AND total >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "online_stores" ADD CONSTRAINT "FK_online_stores_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "online_stores" ADD CONSTRAINT "FK_online_stores_delivery_branch" FOREIGN KEY ("delivery_branch_id") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_lines" ADD CONSTRAINT "FK_order_lines_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_orders_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" ADD CONSTRAINT "FK_orders_customer" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_status_history" ADD CONSTRAINT "FK_order_status_history_order" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "order_status_history" DROP CONSTRAINT "FK_order_status_history_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_orders_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "orders" DROP CONSTRAINT "FK_orders_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "order_lines" DROP CONSTRAINT "FK_order_lines_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "online_stores" DROP CONSTRAINT "FK_online_stores_delivery_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "online_stores" DROP CONSTRAINT "FK_online_stores_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "CHK_sales_amounts"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "CHK_sales_amounts" CHECK (subtotal >= 0 AND discount_amount >= 0 AND discount_amount <= subtotal AND total >= 0)`,
    );
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "delivery_fee"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_notifications_user_read"`,
    );
    await queryRunner.query(`DROP TABLE "notifications"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_order_status_history_order"`,
    );
    await queryRunner.query(`DROP TABLE "order_status_history"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_orders_business_number"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_orders_public_token"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_orders_branch_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_orders_phone_created"`);
    await queryRunner.query(`DROP TABLE "orders"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_order_lines_order_position"`,
    );
    await queryRunner.query(`DROP TABLE "order_lines"`);
    await queryRunner.query(`DROP TABLE "online_stores"`);
  }
}
