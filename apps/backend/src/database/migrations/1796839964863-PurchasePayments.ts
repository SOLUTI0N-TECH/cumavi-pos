import { MigrationInterface, QueryRunner } from 'typeorm';

export class PurchasePayments1796839964863 implements MigrationInterface {
  name = 'PurchasePayments1796839964863';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "purchase_payments" ("id" uuid NOT NULL, "business_id" uuid NOT NULL, "purchase_order_id" uuid NOT NULL, "payment_method_id" uuid NOT NULL, "method_name" character varying(60) NOT NULL, "is_cash" boolean NOT NULL, "amount" numeric(12,2) NOT NULL, "paid_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "reference" character varying(120), "note" text, "user_id" uuid NOT NULL, "cash_movement_id" uuid, CONSTRAINT "CHK_purchase_payments_amount" CHECK (amount > 0), CONSTRAINT "PK_9765d702e073d3cdf9b1600792d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_purchase_payments_order" ON "purchase_payments" ("purchase_order_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_payments" ADD CONSTRAINT "FK_purchase_payments_order" FOREIGN KEY ("purchase_order_id") REFERENCES "purchase_orders"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_payments" ADD CONSTRAINT "FK_purchase_payments_method" FOREIGN KEY ("payment_method_id") REFERENCES "payment_methods"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_payments" ADD CONSTRAINT "FK_purchase_payments_cash_movement" FOREIGN KEY ("cash_movement_id") REFERENCES "cash_movements"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "purchase_payments" DROP CONSTRAINT "FK_purchase_payments_cash_movement"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_payments" DROP CONSTRAINT "FK_purchase_payments_method"`,
    );
    await queryRunner.query(
      `ALTER TABLE "purchase_payments" DROP CONSTRAINT "FK_purchase_payments_order"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_purchase_payments_order"`,
    );
    await queryRunner.query(`DROP TABLE "purchase_payments"`);
  }
}
