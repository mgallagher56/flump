import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * `sign_in_codes`: one row for each sign-in code WorkOS emailed for Flump's own sign-in page, for
 * the ten minutes the code works. A keyed digest of the code, never the code, the email address or
 * the account. No entity: `SignInCodesStore` is its only reader.
 */
export class AddSignInCodes1798530000000 implements MigrationInterface {
  name = "AddSignInCodes1798530000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sign_in_codes" (
        "ticket_id" character varying(32) NOT NULL,
        "digest" character varying(64) NOT NULL,
        "attempt" character varying(255),
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "PK_sign_in_codes" PRIMARY KEY ("ticket_id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_sign_in_codes_expires_at" ON "sign_in_codes" ("expires_at")`,
    );
  }

  /** Whoever is part way through signing in asks for another code. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`DROP TABLE IF EXISTS "sign_in_codes"`);
  }
}
