import { MigrationInterface, QueryRunner } from 'typeorm';

export class TeamPin1796786365176 implements MigrationInterface {
  name = 'TeamPin1796786365176';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD "pin_failed_attempts" integer NOT NULL DEFAULT '0'`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD "pin_locked_until" TIMESTAMP WITH TIME ZONE`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD "pin_updated_at" TIMESTAMP WITH TIME ZONE`,
    );
    // El hash scrypt mide 136 caracteres; sin DROP para no perder datos.
    await queryRunner.query(
      `ALTER TABLE "memberships" ALTER COLUMN "pin_hash" TYPE character varying(255)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Los PIN guardados no entran en 100 caracteres.
    await queryRunner.query(`UPDATE "memberships" SET "pin_hash" = NULL`);
    await queryRunner.query(
      `ALTER TABLE "memberships" ALTER COLUMN "pin_hash" TYPE character varying(100)`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP COLUMN "pin_updated_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP COLUMN "pin_locked_until"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP COLUMN "pin_failed_attempts"`,
    );
  }
}
