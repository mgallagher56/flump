import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

export const PLUS_EMAILS_DOWN_REFUSAL =
  "plus_emails has rows; reverting would lose the record of which renewal and cancellation emails were sent";

export class AddPlusEmails1799410000000 implements MigrationInterface {
  name = "AddPlusEmails1799410000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "plus_emails" (
        "provider_ref" character varying(255) NOT NULL,
        "kind" character varying(16) NOT NULL,
        "about_at" timestamptz NOT NULL,
        "user_id" character varying NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "sent_at" timestamptz,
        "outcome" text,
        CONSTRAINT "PK_plus_emails" PRIMARY KEY ("provider_ref", "kind", "about_at"),
        CONSTRAINT "CHK_plus_emails_kind"
          CHECK ("kind" IN ('reminder', 'early_reminder', 'renewed', 'cancelled')),
        CONSTRAINT "CHK_plus_emails_outcome"
          CHECK ("outcome" IN ('sent', 'no_address', 'address_rejected', 'not_needed'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_plus_emails_user" ON "plus_emails" ("user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const table = parseFirstRow(
      "plusEmails.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"plus_emails"') IS NOT NULL AS "present"`),
    );
    if (!table.present) {
      return;
    }
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "plus_emails" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "plusEmails.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "plus_emails") AS "found"`),
    );
    if (rows.found) {
      throw new Error(PLUS_EMAILS_DOWN_REFUSAL);
    }
    await queryRunner.query(`DROP TABLE "plus_emails"`);
  }
}
