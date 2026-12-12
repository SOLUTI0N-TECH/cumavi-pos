import { MigrationInterface, QueryRunner } from 'typeorm';

export class CashSales1792004781282 implements MigrationInterface {
  name = 'CashSales1792004781282';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "cash_sessions" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "cash_register_id" uuid NOT NULL, "status" character varying(10) NOT NULL DEFAULT 'open', "opened_by" uuid NOT NULL, "opened_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "opening_amount" numeric(12,2) NOT NULL, "closed_by" uuid, "closed_at" TIMESTAMP WITH TIME ZONE, "counted_amount" numeric(12,2), "expected_amount" numeric(12,2), "difference" numeric(12,2), "closing_note" text, "close_snapshot" jsonb, CONSTRAINT "CHK_cash_sessions_amounts" CHECK (opening_amount >= 0 AND (counted_amount IS NULL OR counted_amount >= 0)), CONSTRAINT "CHK_cash_sessions_status" CHECK (status IN ('open', 'closed')), CONSTRAINT "PK_946ea5ce864b10fb70162708448" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cash_sessions_branch_opened" ON "cash_sessions" ("branch_id", "opened_at") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_cash_sessions_register_open" ON "cash_sessions" ("cash_register_id") WHERE status = 'open'`,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_lines" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "sale_id" uuid NOT NULL, "position" integer NOT NULL, "product_id" uuid NOT NULL, "variant_id" uuid NOT NULL, "product_name" character varying(120) NOT NULL, "variant_label" character varying(120), "unit_price" numeric(12,2) NOT NULL, "quantity" integer NOT NULL, "line_subtotal" numeric(12,2) NOT NULL, "discount_amount" numeric(12,2) NOT NULL DEFAULT '0', "line_total" numeric(12,2) NOT NULL, "unit_cost" numeric(12,2) NOT NULL, "returned_quantity" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_sale_lines_returned" CHECK (returned_quantity >= 0 AND returned_quantity <= quantity), CONSTRAINT "CHK_sale_lines_quantity" CHECK (quantity > 0), CONSTRAINT "PK_d3e4396511029d8a97d9e946fb1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_sale_lines_sale_position" ON "sale_lines" ("sale_id", "position") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_payments" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "sale_id" uuid NOT NULL, "payment_method_id" uuid NOT NULL, "position" integer NOT NULL, "method_type" character varying(15) NOT NULL, "method_name" character varying(40) NOT NULL, "is_cash" boolean NOT NULL, "amount" numeric(12,2) NOT NULL, "tendered" numeric(12,2), "change" numeric(12,2), "reference" character varying(80), CONSTRAINT "CHK_sale_payments_change" CHECK ((change IS NULL OR is_cash) AND (tendered IS NULL OR tendered >= amount)), CONSTRAINT "CHK_sale_payments_amount" CHECK (amount > 0), CONSTRAINT "PK_1117d02608a00d131b95f60a58e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sale_payments_sale" ON "sale_payments" ("sale_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_return_lines" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "return_id" uuid NOT NULL, "sale_line_id" uuid NOT NULL, "quantity" integer NOT NULL, "amount" numeric(12,2) NOT NULL, "restock" boolean NOT NULL, CONSTRAINT "CHK_sale_return_lines_quantity" CHECK (quantity > 0 AND amount >= 0), CONSTRAINT "PK_86acacfcdc5fa0272b4af7f7345" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_sale_return_lines_return_line" ON "sale_return_lines" ("return_id", "sale_line_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sale_returns" ("id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "sale_id" uuid NOT NULL, "number" integer NOT NULL, "cash_session_id" uuid NOT NULL, "refund_payment_method_id" uuid NOT NULL, "refund_method_type" character varying(15) NOT NULL, "refund_method_name" character varying(40) NOT NULL, "refund_is_cash" boolean NOT NULL, "amount" numeric(12,2) NOT NULL, "reason" text NOT NULL, "user_id" uuid NOT NULL, "user_name" character varying(120) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_sale_returns_amount" CHECK (amount >= 0), CONSTRAINT "PK_0dacb97f81ef1ca47f61409f844" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sale_returns_cash_session" ON "sale_returns" ("cash_session_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sale_returns_sale" ON "sale_returns" ("sale_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_sale_returns_branch_number" ON "sale_returns" ("branch_id", "number") `,
    );
    await queryRunner.query(
      `CREATE TABLE "sales" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "cash_register_id" uuid, "cash_session_id" uuid, "number" integer NOT NULL, "channel" character varying(15) NOT NULL DEFAULT 'pos', "order_id" uuid, "status" character varying(20) NOT NULL DEFAULT 'completed', "subtotal" numeric(12,2) NOT NULL, "discount_amount" numeric(12,2) NOT NULL DEFAULT '0', "total" numeric(12,2) NOT NULL, "total_cost" numeric(12,2) NOT NULL, "amount_received" numeric(12,2) NOT NULL, "change_amount" numeric(12,2) NOT NULL DEFAULT '0', "note" text, "cashier_user_id" uuid NOT NULL, "cashier_name" character varying(120) NOT NULL, "sold_at" TIMESTAMP WITH TIME ZONE NOT NULL, "cancelled_at" TIMESTAMP WITH TIME ZONE, "cancelled_by" uuid, "cancelled_by_name" character varying(120), "cancel_reason" text, CONSTRAINT "CHK_sales_amounts" CHECK (subtotal >= 0 AND discount_amount >= 0 AND discount_amount <= subtotal AND total >= 0), CONSTRAINT "CHK_sales_channel" CHECK (channel IN ('pos', 'online_order')), CONSTRAINT "CHK_sales_status" CHECK (status IN ('completed', 'cancelled', 'partially_returned', 'returned')), CONSTRAINT "PK_4f0bc990ae81dba46da680895ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sales_cash_session" ON "sales" ("cash_session_id") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_sales_business_sold_at" ON "sales" ("business_id", "sold_at") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_sales_order" ON "sales" ("order_id") WHERE order_id IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_sales_branch_number" ON "sales" ("branch_id", "number") `,
    );
    await queryRunner.query(
      `CREATE TABLE "cash_movements" ("id" uuid NOT NULL, "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "session_id" uuid NOT NULL, "type" character varying(3) NOT NULL, "amount" numeric(12,2) NOT NULL, "reason" character varying(20) NOT NULL, "description" text, "photo_file_id" uuid, "source_type" character varying(20), "source_id" uuid, "user_id" uuid NOT NULL, "user_name" character varying(120) NOT NULL, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_cash_movements_amount" CHECK (amount > 0), CONSTRAINT "CHK_cash_movements_reason" CHECK (reason IN ('change_fund', 'expense', 'withdrawal', 'supplier_payment', 'other')), CONSTRAINT "CHK_cash_movements_type" CHECK (type IN ('in', 'out')), CONSTRAINT "PK_25faead19e1ff74153a01604d37" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_cash_movements_session" ON "cash_movements" ("session_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" ADD CONSTRAINT "FK_cash_sessions_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" ADD CONSTRAINT "FK_cash_sessions_register" FOREIGN KEY ("cash_register_id") REFERENCES "cash_registers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" ADD CONSTRAINT "FK_cash_sessions_opened_by" FOREIGN KEY ("opened_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" ADD CONSTRAINT "FK_cash_sessions_closed_by" FOREIGN KEY ("closed_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_lines" ADD CONSTRAINT "FK_sale_lines_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_payments" ADD CONSTRAINT "FK_sale_payments_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_payments" ADD CONSTRAINT "FK_sale_payments_method" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_return_lines" ADD CONSTRAINT "FK_sale_return_lines_return" FOREIGN KEY ("return_id") REFERENCES "sale_returns"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_return_lines" ADD CONSTRAINT "FK_sale_return_lines_sale_line" FOREIGN KEY ("sale_line_id") REFERENCES "sale_lines"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_returns" ADD CONSTRAINT "FK_sale_returns_sale" FOREIGN KEY ("sale_id") REFERENCES "sales"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_returns" ADD CONSTRAINT "FK_sale_returns_cash_session" FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "FK_sales_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "FK_sales_cash_session" FOREIGN KEY ("cash_session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_movements" ADD CONSTRAINT "FK_cash_movements_session" FOREIGN KEY ("session_id") REFERENCES "cash_sessions"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "cash_movements" DROP CONSTRAINT "FK_cash_movements_session"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "FK_sales_cash_session"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "FK_sales_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_returns" DROP CONSTRAINT "FK_sale_returns_cash_session"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_returns" DROP CONSTRAINT "FK_sale_returns_sale"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_return_lines" DROP CONSTRAINT "FK_sale_return_lines_sale_line"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_return_lines" DROP CONSTRAINT "FK_sale_return_lines_return"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_payments" DROP CONSTRAINT "FK_sale_payments_method"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_payments" DROP CONSTRAINT "FK_sale_payments_sale"`,
    );
    await queryRunner.query(
      `ALTER TABLE "sale_lines" DROP CONSTRAINT "FK_sale_lines_sale"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" DROP CONSTRAINT "FK_cash_sessions_closed_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" DROP CONSTRAINT "FK_cash_sessions_opened_by"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" DROP CONSTRAINT "FK_cash_sessions_register"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_sessions" DROP CONSTRAINT "FK_cash_sessions_branch"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_cash_movements_session"`);
    await queryRunner.query(`DROP TABLE "cash_movements"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_sales_branch_number"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_sales_order"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sales_business_sold_at"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sales_cash_session"`);
    await queryRunner.query(`DROP TABLE "sales"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_sale_returns_branch_number"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_sale_returns_sale"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_sale_returns_cash_session"`,
    );
    await queryRunner.query(`DROP TABLE "sale_returns"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_sale_return_lines_return_line"`,
    );
    await queryRunner.query(`DROP TABLE "sale_return_lines"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sale_payments_sale"`);
    await queryRunner.query(`DROP TABLE "sale_payments"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_sale_lines_sale_position"`,
    );
    await queryRunner.query(`DROP TABLE "sale_lines"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_cash_sessions_register_open"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_cash_sessions_branch_opened"`,
    );
    await queryRunner.query(`DROP TABLE "cash_sessions"`);
  }
}
