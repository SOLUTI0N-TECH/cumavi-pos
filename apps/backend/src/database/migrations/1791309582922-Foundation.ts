import { MigrationInterface, QueryRunner } from 'typeorm';

export class Foundation1791309582922 implements MigrationInterface {
  name = 'Foundation1791309582922';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "files" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid, "owner_user_id" uuid NOT NULL, "provider" character varying(20) NOT NULL, "storage_key" character varying(500) NOT NULL, "mime_type" character varying(100) NOT NULL, "size_bytes" integer NOT NULL, "width" integer, "height" integer, "sha256" character(64) NOT NULL, "purpose" character varying(30) NOT NULL, "visibility" character varying(10) NOT NULL DEFAULT 'public', "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_files_provider_key" UNIQUE ("provider", "storage_key"), CONSTRAINT "PK_6c16b9093a142e0e7613b04a3d9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_files_business" ON "files" ("business_id") `,
    );
    await queryRunner.query(
      `CREATE TABLE "document_sequences" ("business_id" uuid NOT NULL, "doc_type" character varying(32) NOT NULL, "scope_id" uuid NOT NULL, "next_value" bigint NOT NULL, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_389b0ed114cdc729a334b5ae53f" PRIMARY KEY ("business_id", "doc_type", "scope_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "idempotency_keys" ("user_id" uuid NOT NULL, "key" character varying(255) NOT NULL, "method" character varying(10) NOT NULL, "path" character varying(500) NOT NULL, "request_hash" character(64) NOT NULL, "status" character varying(20) NOT NULL, "response_body" jsonb, "resource_id" uuid, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, CONSTRAINT "PK_392b1af86f210d98d3f0c764728" PRIMARY KEY ("user_id", "key"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_idempotency_keys_expires_at" ON "idempotency_keys" ("expires_at") `,
    );
    await queryRunner.query(
      `CREATE TABLE "audit_logs" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid, "user_id" uuid, "action" character varying(100) NOT NULL, "entity" character varying(100) NOT NULL, "entity_id" uuid, "data" jsonb, "ip" character varying(64), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_1bb179d048bbc581caa3b013439" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_audit_logs_business_created" ON "audit_logs" ("business_id", "created_at") `,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_audit_logs_business_created"`,
    );
    await queryRunner.query(`DROP TABLE "audit_logs"`);
    await queryRunner.query(
      `DROP INDEX "public"."IDX_idempotency_keys_expires_at"`,
    );
    await queryRunner.query(`DROP TABLE "idempotency_keys"`);
    await queryRunner.query(`DROP TABLE "document_sequences"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_files_business"`);
    await queryRunner.query(`DROP TABLE "files"`);
  }
}
