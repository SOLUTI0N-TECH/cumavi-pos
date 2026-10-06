import { MigrationInterface, QueryRunner } from 'typeorm';

export class IdentityBusiness1791310253980 implements MigrationInterface {
  name = 'IdentityBusiness1791310253980';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "auth_identities" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "provider" character varying(20) NOT NULL, "subject" character varying(128) NOT NULL, "sign_in_methods" text array NOT NULL DEFAULT '{}', "phone" character varying(20), "email" character varying(255), "last_used_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "UQ_auth_identities_provider_subject" UNIQUE ("provider", "subject"), CONSTRAINT "PK_63a29aebcddd09448dbeee4666b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "user_devices" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "installation_id" character varying(100) NOT NULL, "platform" character varying(10) NOT NULL, "fcm_token" text, "app_version" character varying(30), "last_seen_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_user_devices_user_installation" UNIQUE ("user_id", "installation_id"), CONSTRAINT "PK_c9e7e648903a9e537347aba4371" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_user_devices_fcm_token" ON "user_devices" ("fcm_token") `,
    );
    await queryRunner.query(
      `CREATE TABLE "users" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "display_name" character varying(120) NOT NULL, "phone_e164" character varying(20), "email" character varying(255), "avatar_file_id" uuid, "is_active" boolean NOT NULL DEFAULT true, "last_login_at" TIMESTAMP WITH TIME ZONE, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_email" ON "users" ("email") WHERE email IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_phone" ON "users" ("phone_e164") WHERE phone_e164 IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "branch_opening_hours" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "branch_id" uuid NOT NULL, "weekday" smallint NOT NULL, "opens" TIME NOT NULL, "closes" TIME NOT NULL, CONSTRAINT "UQ_branch_opening_hours_slot" UNIQUE ("branch_id", "weekday", "opens"), CONSTRAINT "CHK_branch_opening_hours_range" CHECK (closes > opens), CONSTRAINT "CHK_branch_opening_hours_weekday" CHECK (weekday BETWEEN 1 AND 7), CONSTRAINT "PK_811cbd6580dbe074a4b89b83312" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "cash_registers" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "branch_id" uuid NOT NULL, "name" character varying(40) NOT NULL, "name_normalized" character varying(40) NOT NULL, "is_active" boolean NOT NULL DEFAULT true, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_c1cc711056395d079d8f041ce34" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_cash_registers_branch_name" ON "cash_registers" ("branch_id", "name_normalized") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "branches" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "name" character varying(60) NOT NULL, "name_normalized" character varying(60) NOT NULL, "code" character varying(6) NOT NULL, "department" character varying(20), "city" character varying(80), "zone" character varying(80), "address" character varying(200), "lat" numeric(9,6), "lng" numeric(9,6), "phone" character varying(20), "whatsapp" character varying(20), "is_active" boolean NOT NULL DEFAULT true, "is_default" boolean NOT NULL DEFAULT false, "sells_online" boolean NOT NULL DEFAULT false, "pickup_enabled" boolean NOT NULL DEFAULT false, "delivery_enabled" boolean NOT NULL DEFAULT false, "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_7f37d3b42defea97f1df0d19535" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_branches_business_default" ON "branches" ("business_id") WHERE is_default AND deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_branches_business_code" ON "branches" ("business_id", "code") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_branches_business_name" ON "branches" ("business_id", "name_normalized") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "businesses" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "slug" character varying(40) NOT NULL, "name" character varying(80) NOT NULL, "type" character varying(30) NOT NULL, "department" character varying(20) NOT NULL, "city" character varying(80), "logo_file_id" uuid, "nit" character varying(15), "owner_user_id" uuid NOT NULL, "status" character varying(15) NOT NULL DEFAULT 'active', "suspended_reason" text, "timezone" character varying(40) NOT NULL DEFAULT 'America/La_Paz', "currency" character(3) NOT NULL DEFAULT 'BOB', CONSTRAINT "UQ_businesses_slug" UNIQUE ("slug"), CONSTRAINT "CHK_businesses_status" CHECK (status IN ('active', 'suspended', 'closed')), CONSTRAINT "CHK_businesses_nit" CHECK (nit IS NULL OR nit ~ '^[0-9]{5,15}$'), CONSTRAINT "CHK_businesses_slug" CHECK (slug ~ '^[a-z0-9](-?[a-z0-9]){2,39}$'), CONSTRAINT "PK_bc1bf63498dd2368ce3dc8686e8" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "permissions" ("key" character varying(60) NOT NULL, "module" character varying(30) NOT NULL, "scope" character varying(10) NOT NULL, "description" character varying(200) NOT NULL, "is_sensitive" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_017943867ed5ceef9c03edd9745" PRIMARY KEY ("key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "role_permissions" ("role_id" uuid NOT NULL, "permission_key" character varying(60) NOT NULL, CONSTRAINT "PK_064de54701f3ac10466efa130a5" PRIMARY KEY ("role_id", "permission_key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "roles" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "template_key" character varying(30), "name" character varying(50) NOT NULL, "name_normalized" character varying(50) NOT NULL, "description" character varying(200), "is_system" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_roles_business_name" UNIQUE ("business_id", "name_normalized"), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "memberships" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "user_id" uuid NOT NULL, "role_id" uuid NOT NULL, "is_owner" boolean NOT NULL DEFAULT false, "all_branches" boolean NOT NULL DEFAULT false, "status" character varying(10) NOT NULL DEFAULT 'active', "pin_hash" character varying(100), "joined_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "invited_by" uuid, CONSTRAINT "UQ_memberships_business_user" UNIQUE ("business_id", "user_id"), CONSTRAINT "CHK_memberships_status" CHECK (status IN ('active', 'suspended', 'removed')), CONSTRAINT "PK_25d28bd932097a9e90495ede7b4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_memberships_user" ON "memberships" ("user_id") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_memberships_business_owner" ON "memberships" ("business_id") WHERE is_owner`,
    );
    await queryRunner.query(
      `CREATE TABLE "membership_branches" ("membership_id" uuid NOT NULL, "branch_id" uuid NOT NULL, CONSTRAINT "PK_daba727553b28cf81f8db0d1c98" PRIMARY KEY ("membership_id", "branch_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "super_admin_permissions" ("key" character varying(60) NOT NULL, "description" character varying(200), CONSTRAINT "PK_aec5c83b226af888a0b64d07e0b" PRIMARY KEY ("key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "super_admin_roles" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "name" character varying(60) NOT NULL, CONSTRAINT "UQ_super_admin_roles_name" UNIQUE ("name"), CONSTRAINT "PK_e2891bb35d877c9bc9531db628d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "super_admin_role_permissions" ("role_id" uuid NOT NULL, "permission_key" character varying(60) NOT NULL, CONSTRAINT "PK_51f78b52ba9dd68023ddbbf85bf" PRIMARY KEY ("role_id", "permission_key"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "super_admins" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "role_id" uuid NOT NULL, "is_active" boolean NOT NULL DEFAULT true, CONSTRAINT "UQ_super_admins_user" UNIQUE ("user_id"), CONSTRAINT "PK_466d3b6370f0695b22d664e9dff" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "payment_methods" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "type" character varying(15) NOT NULL, "name" character varying(40) NOT NULL, "name_normalized" character varying(40) NOT NULL, "is_cash" boolean NOT NULL DEFAULT false, "is_active" boolean NOT NULL DEFAULT true, "show_online" boolean NOT NULL DEFAULT true, "requires_reference" boolean NOT NULL DEFAULT false, "details" text, "qr_file_id" uuid, "sort_order" integer NOT NULL DEFAULT '0', "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "CHK_payment_methods_cash" CHECK (is_cash = (type = 'cash')), CONSTRAINT "CHK_payment_methods_type" CHECK (type IN ('cash', 'qr', 'card', 'bank_transfer', 'other')), CONSTRAINT "PK_34f9b8c6dfb4ac3559f7e2820d1" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_payment_methods_business_name" ON "payment_methods" ("business_id", "name_normalized") WHERE deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "categories" ("created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "id" uuid NOT NULL DEFAULT gen_random_uuid(), "business_id" uuid NOT NULL, "name" character varying(30) NOT NULL, "name_normalized" character varying(30) NOT NULL, "sort_order" integer NOT NULL DEFAULT '0', "is_archived" boolean NOT NULL DEFAULT false, CONSTRAINT "UQ_categories_business_name" UNIQUE ("business_id", "name_normalized"), CONSTRAINT "CHK_categories_name_length" CHECK (char_length(name) BETWEEN 2 AND 30), CONSTRAINT "PK_24dbc6126a28ff948da33e97d3b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "business_settings" ("business_id" uuid NOT NULL, "cost_update_mode" character varying(10) NOT NULL DEFAULT 'last', "return_window_days" integer NOT NULL DEFAULT '30', "low_stock_threshold" integer NOT NULL DEFAULT '5', "allow_sale_without_session" boolean NOT NULL DEFAULT false, "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "CHK_business_settings_ranges" CHECK (return_window_days BETWEEN 0 AND 365 AND low_stock_threshold >= 0), CONSTRAINT "CHK_business_settings_cost_mode" CHECK (cost_update_mode IN ('last', 'average', 'manual')), CONSTRAINT "PK_df03ffade22f78b9532727d7d47" PRIMARY KEY ("business_id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "refresh_tokens" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "family_id" uuid NOT NULL, "token_hash" character(64) NOT NULL, "parent_id" uuid, "device_id" uuid, "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL, "used_at" TIMESTAMP WITH TIME ZONE, "revoked_at" TIMESTAMP WITH TIME ZONE, "revoked_reason" character varying(30), "ip" character varying(64), "user_agent" character varying(255), "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "UQ_refresh_tokens_hash" UNIQUE ("token_hash"), CONSTRAINT "PK_7d8bee0204106019488c4c50ffa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_refresh_tokens_family" ON "refresh_tokens" ("family_id") `,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_identities" ADD CONSTRAINT "FK_auth_identities_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_devices" ADD CONSTRAINT "FK_user_devices_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_opening_hours" ADD CONSTRAINT "FK_branch_opening_hours_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_registers" ADD CONSTRAINT "FK_cash_registers_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_registers" ADD CONSTRAINT "FK_cash_registers_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "branches" ADD CONSTRAINT "FK_branches_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" ADD CONSTRAINT "FK_businesses_owner" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_role_permissions_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" ADD CONSTRAINT "FK_role_permissions_permission" FOREIGN KEY ("permission_key") REFERENCES "permissions"("key") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "roles" ADD CONSTRAINT "FK_roles_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD CONSTRAINT "FK_memberships_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD CONSTRAINT "FK_memberships_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" ADD CONSTRAINT "FK_memberships_role" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "membership_branches" ADD CONSTRAINT "FK_membership_branches_membership" FOREIGN KEY ("membership_id") REFERENCES "memberships"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "membership_branches" ADD CONSTRAINT "FK_membership_branches_branch" FOREIGN KEY ("branch_id") REFERENCES "branches"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admin_role_permissions" ADD CONSTRAINT "FK_super_admin_role_permissions_role" FOREIGN KEY ("role_id") REFERENCES "super_admin_roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admin_role_permissions" ADD CONSTRAINT "FK_super_admin_role_permissions_permission" FOREIGN KEY ("permission_key") REFERENCES "super_admin_permissions"("key") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admins" ADD CONSTRAINT "FK_super_admins_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admins" ADD CONSTRAINT "FK_super_admins_role" FOREIGN KEY ("role_id") REFERENCES "super_admin_roles"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_methods" ADD CONSTRAINT "FK_payment_methods_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" ADD CONSTRAINT "FK_categories_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "business_settings" ADD CONSTRAINT "FK_business_settings_business" FOREIGN KEY ("business_id") REFERENCES "businesses"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_refresh_tokens_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" ADD CONSTRAINT "FK_refresh_tokens_device" FOREIGN KEY ("device_id") REFERENCES "user_devices"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_refresh_tokens_device"`,
    );
    await queryRunner.query(
      `ALTER TABLE "refresh_tokens" DROP CONSTRAINT "FK_refresh_tokens_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "business_settings" DROP CONSTRAINT "FK_business_settings_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "categories" DROP CONSTRAINT "FK_categories_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "payment_methods" DROP CONSTRAINT "FK_payment_methods_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admins" DROP CONSTRAINT "FK_super_admins_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admins" DROP CONSTRAINT "FK_super_admins_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admin_role_permissions" DROP CONSTRAINT "FK_super_admin_role_permissions_permission"`,
    );
    await queryRunner.query(
      `ALTER TABLE "super_admin_role_permissions" DROP CONSTRAINT "FK_super_admin_role_permissions_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "membership_branches" DROP CONSTRAINT "FK_membership_branches_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "membership_branches" DROP CONSTRAINT "FK_membership_branches_membership"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP CONSTRAINT "FK_memberships_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP CONSTRAINT "FK_memberships_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "memberships" DROP CONSTRAINT "FK_memberships_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "roles" DROP CONSTRAINT "FK_roles_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP CONSTRAINT "FK_role_permissions_permission"`,
    );
    await queryRunner.query(
      `ALTER TABLE "role_permissions" DROP CONSTRAINT "FK_role_permissions_role"`,
    );
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP CONSTRAINT "FK_businesses_owner"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branches" DROP CONSTRAINT "FK_branches_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_registers" DROP CONSTRAINT "FK_cash_registers_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "cash_registers" DROP CONSTRAINT "FK_cash_registers_business"`,
    );
    await queryRunner.query(
      `ALTER TABLE "branch_opening_hours" DROP CONSTRAINT "FK_branch_opening_hours_branch"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_devices" DROP CONSTRAINT "FK_user_devices_user"`,
    );
    await queryRunner.query(
      `ALTER TABLE "auth_identities" DROP CONSTRAINT "FK_auth_identities_user"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_refresh_tokens_family"`);
    await queryRunner.query(`DROP TABLE "refresh_tokens"`);
    await queryRunner.query(`DROP TABLE "business_settings"`);
    await queryRunner.query(`DROP TABLE "categories"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_payment_methods_business_name"`,
    );
    await queryRunner.query(`DROP TABLE "payment_methods"`);
    await queryRunner.query(`DROP TABLE "super_admins"`);
    await queryRunner.query(`DROP TABLE "super_admin_role_permissions"`);
    await queryRunner.query(`DROP TABLE "super_admin_roles"`);
    await queryRunner.query(`DROP TABLE "super_admin_permissions"`);
    await queryRunner.query(`DROP TABLE "membership_branches"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_memberships_business_owner"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_memberships_user"`);
    await queryRunner.query(`DROP TABLE "memberships"`);
    await queryRunner.query(`DROP TABLE "roles"`);
    await queryRunner.query(`DROP TABLE "role_permissions"`);
    await queryRunner.query(`DROP TABLE "permissions"`);
    await queryRunner.query(`DROP TABLE "businesses"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_branches_business_name"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_branches_business_code"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_branches_business_default"`,
    );
    await queryRunner.query(`DROP TABLE "branches"`);
    await queryRunner.query(
      `DROP INDEX "public"."UQ_cash_registers_branch_name"`,
    );
    await queryRunner.query(`DROP TABLE "cash_registers"`);
    await queryRunner.query(`DROP TABLE "branch_opening_hours"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_phone"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_email"`);
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_user_devices_fcm_token"`);
    await queryRunner.query(`DROP TABLE "user_devices"`);
    await queryRunner.query(`DROP TABLE "auth_identities"`);
  }
}
