import { type MigrationInterface, type QueryRunner } from 'typeorm';

export class AddPunahSsoFields1776000000000 implements MigrationInterface {
  name = 'AddPunahSsoFields1776000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "core"."workspace" ADD COLUMN IF NOT EXISTS "punahPartnerId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."workspace" ADD COLUMN IF NOT EXISTS "punahOwnerUserId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."workspace" ADD COLUMN IF NOT EXISTS "punahHostDomain" character varying`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_WORKSPACE_PUNAH_PARTNER_ID" ON "core"."workspace" ("punahPartnerId")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_WORKSPACE_PUNAH_OWNER_USER_ID" ON "core"."workspace" ("punahOwnerUserId") WHERE "punahOwnerUserId" IS NOT NULL AND "deletedAt" IS NULL`,
    );

    await queryRunner.query(
      `ALTER TABLE "core"."user" ADD COLUMN IF NOT EXISTS "punahUserId" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."user" ADD COLUMN IF NOT EXISTS "punahCredentialVersion" integer`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_USER_PUNAH_USER_ID" ON "core"."user" ("punahUserId") WHERE "punahUserId" IS NOT NULL AND "deletedAt" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "core"."UQ_USER_PUNAH_USER_ID"`);
    await queryRunner.query(
      `ALTER TABLE "core"."user" DROP COLUMN IF EXISTS "punahCredentialVersion"`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."user" DROP COLUMN IF EXISTS "punahUserId"`,
    );

    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."UQ_WORKSPACE_PUNAH_OWNER_USER_ID"`,
    );
    await queryRunner.query(
      `DROP INDEX IF EXISTS "core"."IDX_WORKSPACE_PUNAH_PARTNER_ID"`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."workspace" DROP COLUMN IF EXISTS "punahHostDomain"`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."workspace" DROP COLUMN IF EXISTS "punahOwnerUserId"`,
    );
    await queryRunner.query(
      `ALTER TABLE "core"."workspace" DROP COLUMN IF EXISTS "punahPartnerId"`,
    );
  }
}
