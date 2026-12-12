import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurchaseOrders1796837685192 implements MigrationInterface {
  name = 'PurchaseOrders1796837685192';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "purchase_orders" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "supplier_id" uuid NOT NULL, "number" integer NOT NULL, "status" character varying(20) NOT NULL DEFAULT 'draft', "payment_status" character varying(10) NOT NULL DEFAULT 'unpaid', "expected_date" date, "due_date" date, "subtotal" numeric(12,2) NOT NULL DEFAULT '0', "discount_amount" numeric(12,2) NOT NULL DEFAULT '0', "tax_amount" numeric(12,2) NOT NULL DEFAULT '0', "total" numeric(12,2) NOT NULL DEFAULT '0', "received_amount" numeric(12,2) NOT NULL DEFAULT '0', "paid_amount" numeric(12,2) NOT NULL DEFAULT '0', "closed_with_pending" boolean NOT NULL DEFAULT false, "note" text, "created_by" uuid NOT NULL, "confirmed_at" TIMESTAMP WITH TIME ZONE, "confirmed_by" uuid, "cancelled_at" TIMESTAMP WITH TIME ZONE, "cancelled_by" uuid, "cancel_reason" character varying(300), CONSTRAINT "UQ_purchase_orders_business_number" UNIQUE ("business_id", "number"), CONSTRAINT "CHK_purchase_orders_amounts" CHECK (subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND total >= 0 AND paid_amount >= 0 AND received_amount >= 0), CONSTRAINT "CHK_purchase_orders_payment_status" CHECK (payment_status IN ('unpaid', 'partial', 'paid')), CONSTRAINT "CHK_purchase_orders_status" CHECK (status IN ('draft', 'confirmed', 'partially_received', 'received', 'cancelled')), CONSTRAINT "PK_05148947415204a897e8beb2553" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_purchase_orders_supplier" ON "purchase_orders" ("supplier_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_purchase_orders_business_created" ON "purchase_orders" ("business_id", "created_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_order_lines" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "purchase_order_id" uuid NOT NULL, "position" integer NOT NULL, "product_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "product_name" character varying(120) NOT NULL, "variant_label" character varying(200), "quantity_ordered" integer NOT NULL, "quantity_received" integer NOT NULL DEFAULT '0', "unit_cost" numeric(12,2) NOT NULL, "discount_amount" numeric(12,2) NOT NULL DEFAULT '0', "line_total" numeric(12,2) NOT NULL, "allocated_total" numeric(12,2) NOT NULL, "unit_cost_effective" numeric(12,2) NOT NULL, CONSTRAINT "UQ_purchase_order_lines_variant" UNIQUE ("purchase_order_id", "variant_id"), CONSTRAINT "CHK_purchase_order_lines_amounts" CHECK (unit_cost >= 0 AND discount_amount >= 0 AND line_total >= 0 AND allocated_total >= 0 AND unit_cost_effective >= 0), CONSTRAINT "CHK_purchase_order_lines_received" CHECK (quantity_received >= 0 AND quantity_received <= quantity_ordered), CONSTRAINT "CHK_purchase_order_lines_ordered" CHECK (quantity_ordered > 0), CONSTRAINT "PK_34a2082d2abb10c5d8713bc19b8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_receipts" ("id" uuid NOT NULL, "purchase_order_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "received_by" uuid NOT NULL, "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "note" text, CONSTRAINT "PK_e98baf4459530343eebf88fdbdf" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_purchase_receipts_order" ON "purchase_receipts" ("purchase_order_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "purchase_receipt_lines" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "receipt_id" uuid NOT NULL, "order_line_id" uuid NOT NULL, "quantity" integer NOT NULL, "unit_cost" numeric(12,2) NOT NULL, CONSTRAINT "CHK_purchase_receipt_lines_quantity" CHECK (quantity > 0), CONSTRAINT "PK_e791198bd77f147ce041af4b3c3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_purchase_receipt_lines_receipt" ON "purchase_receipt_lines" ("receipt_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" ADD CONSTRAINT "FK_purchase_orders_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" ADD CONSTRAINT "FK_purchase_orders_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" ADD CONSTRAINT "FK_purchase_orders_supplier" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "FK_purchase_order_lines_order" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_lines" ADD CONSTRAINT "FK_purchase_order_lines_variant" FOREIGN KEY ("variant_id") REFERENCES "product_variants"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_receipts" ADD CONSTRAINT "FK_purchase_receipts_order" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_receipt_lines" ADD CONSTRAINT "FK_purchase_receipt_lines_receipt" FOREIGN KEY ("receipt_id") REFERENCES "purchase_receipts"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_receipt_lines" ADD CONSTRAINT "FK_purchase_receipt_lines_order_line" FOREIGN KEY ("order_line_id") REFERENCES "purchase_order_lines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_receipt_lines" DROP CONSTRAINT "FK_purchase_receipt_lines_order_line"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_receipt_lines" DROP CONSTRAINT "FK_purchase_receipt_lines_receipt"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_receipts" DROP CONSTRAINT "FK_purchase_receipts_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_lines" DROP CONSTRAINT "FK_purchase_order_lines_variant"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_order_lines" DROP CONSTRAINT "FK_purchase_order_lines_order"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" DROP CONSTRAINT "FK_purchase_orders_supplier"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" DROP CONSTRAINT "FK_purchase_orders_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_orders" DROP CONSTRAINT "FK_purchase_orders_business"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_purchase_receipt_lines_receipt"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_receipt_lines"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_purchase_receipts_order"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_receipts"`);
    await queryRunner.query(`DROP TABLE "purchase_order_lines"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_purchase_orders_business_created"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_purchase_orders_supplier"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_orders"`);
  }
}
