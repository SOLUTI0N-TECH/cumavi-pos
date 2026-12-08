import { MigrationInterface, QueryRunner } from 'typeorm';

export class TeamCustomers1792009905229 implements MigrationInterface {
  name = 'TeamCustomers1792009905229';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "customers" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL, "business_id" uuid NOT NULL, "name" character varying(120) NOT NULL, "name_normalized" character varying(120) NOT NULL, "phone_e164" character varying(15), "email" character varying(255), "doc_type" character varying(3), "doc_number" character varying(20), "invoice_name" character varying(120), "address" character varying(200), "note" text, "user_id" uuid, "source" character varying(15) NOT NULL DEFAULT 'pos', "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_customers_doc_type" CHECK (doc_type IS NULL OR doc_type IN ('ci', 'nit')), CONSTRAINT "CHK_customers_source" CHECK (source IN ('pos', 'online_order')), CONSTRAINT "PK_133ec679a801fab5e070f73d3ea" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_customers_business_name" ON "customers" ("business_id", "name_normalized") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_customers_business_phone" ON "customers" ("business_id", "phone_e164") WHERE phone_e164 IS NOT NULL AND deleted_at IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE "sales" ADD "customer_id" uuid`);
    await queryRunner.query(
      `CREATE INDEX "IDX_sales_customer" ON "sales" ("customer_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" ADD CONSTRAINT "FK_customers_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sales" ADD CONSTRAINT "FK_sales_customer" FOREIGN KEY ("customer_id") REFERENCES "customers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "sales" DROP CONSTRAINT "FK_sales_customer"`,
    );
    await queryRunner.query(
      `ALTER TABLE "customers" DROP CONSTRAINT "FK_customers_business"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_sales_customer"`);
    await queryRunner.query(`ALTER TABLE "sales" DROP COLUMN "customer_id"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_customers_business_phone"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_customers_business_name"`,
    );
    await queryRunner.query(`DROP TABLE "customers"`);
  }
}
