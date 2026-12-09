import { MigrationInterface, QueryRunner } from 'typeorm';

export class Suppliers1796836295677 implements MigrationInterface {
  name = 'Suppliers1796836295677';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "suppliers" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "name_normalized" character varying(120) NOT NULL, "nit" character varying(20), "contact_name" character varying(120), "phone_e164" character varying(15), "email" character varying(255), "address" character varying(200), "note" text, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_b70ac51766a9e3144f778cfe81e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_suppliers_business_name" ON "suppliers" ("business_id", "name_normalized") `,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_batches" ADD "supplier_id" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "suppliers" ADD CONSTRAINT "FK_suppliers_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_batches" ADD CONSTRAINT "FK_stock_batches_supplier" FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "stock_batches" DROP CONSTRAINT "FK_stock_batches_supplier"`,
    );
    await queryRunner.query(
      `ALTER TABLE "suppliers" DROP CONSTRAINT "FK_suppliers_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "stock_batches" DROP COLUMN "supplier_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_suppliers_business_name"`);
    await queryRunner.query(`DROP TABLE "suppliers"`);
  }
}
