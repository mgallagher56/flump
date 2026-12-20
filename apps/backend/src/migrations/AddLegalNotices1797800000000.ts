import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Legal change notices (20 Dec 2026): `legal_notices` records each email telling a person that the
 * terms of use or the privacy notice changed, one row per user, document and version, so a resumed
 * send skips everyone already told. A row is claimed (`claimed_at`) before the send and marked
 * `sent_at` after it; a row with neither `sent_at` nor `skipped_reason` is a send that may not have
 * finished, retried with the same Idempotency-Key. `skipped_reason` records a person who cannot be
 * emailed (no address, or the provider refused it), so a run ends. No address is stored. Deleted with the account and kept on a
 * financial reset (USER_DATA_REGISTRY).
 */
export const LEGAL_NOTICES_DOWN_REFUSAL =
  "legal_notices has rows; reverting would lose the record of who was emailed";

export class AddLegalNotices1797800000000 implements MigrationInterface {
  name = "AddLegalNotices1797800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "legal_notices" (
        "user_id" character varying NOT NULL,
        "document" character varying(16) NOT NULL,
        "version" character varying(16) NOT NULL,
        "claimed_at" timestamptz NOT NULL DEFAULT now(),
        "sent_at" timestamptz,
        "skipped_reason" character varying(16),
        CONSTRAINT "PK_legal_notices" PRIMARY KEY ("user_id", "document", "version"),
        CONSTRAINT "CHK_legal_notices_document" CHECK ("document" IN ('terms', 'privacy')),
        CONSTRAINT "CHK_legal_notices_skipped_reason"
          CHECK ("skipped_reason" IN ('no_address', 'address_rejected')),
        CONSTRAINT "CHK_legal_notices_one_outcome"
          CHECK ("sent_at" IS NULL OR "skipped_reason" IS NULL)
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would forget who was told, and a new send would email them again. While
    // any row exists the revert is refused; the lock is taken before the check.
    const table = parseFirstRow(
      "legalNotices.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"legal_notices"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "legal_notices" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "legalNotices.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "legal_notices") AS "found"`),
      );
      if (rows.found) {
        throw new Error(LEGAL_NOTICES_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "legal_notices"`);
  }
}
