import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export class AddMcpSignInApprovals1799500000000 implements MigrationInterface {
  name = "AddMcpSignInApprovals1799500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "mcp_sign_in_approvals" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "client_id" character varying(512) NOT NULL,
        "expires_at" timestamptz NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_mcp_sign_in_approvals" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_mcp_sign_in_approvals_user" ON "mcp_sign_in_approvals" ("user_id", "client_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "mcp_sign_in_people" (
        "id" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_mcp_sign_in_people" PRIMARY KEY ("id")
      )`);
    await queryRunner.query(`
      ALTER TABLE "mcp_oauth_connections" ADD COLUMN IF NOT EXISTS "sign_in_id" uuid`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mcp_oauth_connections_sign_in" ON "mcp_oauth_connections" ("sign_in_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_mcp_oauth_connections_sign_in"`);
    await queryRunner.query(`
      ALTER TABLE "mcp_oauth_connections" DROP COLUMN IF EXISTS "sign_in_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "mcp_sign_in_people"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "mcp_sign_in_approvals"`);
  }
}
