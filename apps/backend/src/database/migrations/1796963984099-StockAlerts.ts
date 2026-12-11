import { MigrationInterface, QueryRunner } from 'typeorm';

export class StockAlerts1796963984099 implements MigrationInterface {
  name = 'StockAlerts1796963984099';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_purchase_order_lines_variant" ON "purchase_order_lines" ("variant_id") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_purchase_order_lines_variant"`,
    );
  }
}
