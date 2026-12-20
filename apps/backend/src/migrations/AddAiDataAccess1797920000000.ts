import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * AI data access (owner, 20 Dec 2026): personal details are hidden from AI unless the person turns
 * them on, and AI reads only the data sets they turn on, one by one.
 * - `ai_data_access`: at most one row per person (the unique index): the data set keys they have
 *   turned on, whether personal details are shown, and a version counting saves. No row reads as
 *   nothing shared. A CHECK holds the keys to the known list; a new key needs a migration.
 *   Deleted with the account and by a financial data reset (which also revokes every AI token).
 * - `audit_events` gains `ai_data_access.changed`, one row per save with the keys and the switch.
 *   The CHECK is replaced as in AuditActionManualEntitlement1797500000000: drop, add NOT VALID,
 *   validate, in one transaction, which is acceptable because audit_events is small.
 *
 * The lists below are fixed history: they must not follow AI_DATA_SETS or AUDIT_ACTIONS as those
 * grow.
 */
export const AI_DATA_ACCESS_SETS = [
  "accounts",
  "budget",
  "debt",
  "selfAssessment",
  "workLog",
  "savingsGoals",
  "retirement",
  "profile",
];
export const AUDIT_ACTION_CONSTRAINT = "CHK_audit_events_action";
const BEFORE = [
  "mcp_token.minted",
  "mcp_token.revoked",
  "bank_connection.connected",
  "bank_connection.disconnected",
  "account.deleted",
  "financial_data.reset",
  "user.deleted",
  "user.exported",
  "session.signed_out",
  "change_set.committed",
  "change_set.reverted",
  "billing.dispute_created",
  "billing.dispute_closed",
  "billing.early_fraud_warning_created",
  "entitlement.manual_granted",
  "entitlement.manual_removed",
];
export const AI_DATA_ACCESS_AUDIT_ACTIONS = ["ai_data_access.changed"];
const AFTER = [...BEFORE, ...AI_DATA_ACCESS_AUDIT_ACTIONS];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const AI_DATA_ACCESS_DOWN_REFUSAL =
  "ai_data_access or its audit rows exist; reverting would delete people's AI choices or audit history";

const PRESENT = z.object({ present: z.boolean() });
const FOUND = z.object({ found: z.boolean() });

async function replaceCheck(queryRunner: QueryRunner, expr: string): Promise<void> {
  await queryRunner.query(
    `ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${AUDIT_ACTION_CONSTRAINT}"`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_events" ADD CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}" CHECK (${expr}) NOT VALID`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}"`,
  );
}

export class AddAiDataAccess1797920000000 implements MigrationInterface {
  name = "AddAiDataAccess1797920000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const keys = `ARRAY[${AI_DATA_ACCESS_SETS.map((k) => `'${k}'`).join(", ")}]::text[]`;
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ai_data_access" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "data_sets" text[] NOT NULL DEFAULT '{}',
        "show_personal_details" boolean NOT NULL DEFAULT false,
        "version" integer NOT NULL DEFAULT 1,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ai_data_access_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_ai_data_access_data_sets" CHECK ("data_sets" <@ ${keys}),
        CONSTRAINT "CHK_ai_data_access_version" CHECK ("version" >= 1)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_ai_data_access_user_id" ON "ai_data_access" ("user_id")`,
    );
    await replaceCheck(queryRunner, inList(AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Reverting would drop people's choices (and with them the record that they chose to share
    // less) or leave audit rows the older CHECK refuses. While any row exists the revert is
    // refused unchanged; the locks are taken before the checks.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    const present = parseFirstRow(
      "aiDataAccess.down.table",
      PRESENT,
      await queryRunner.query(`SELECT to_regclass('"ai_data_access"') IS NOT NULL AS "present"`),
    );
    if (present.present) {
      await queryRunner.query(`LOCK TABLE "ai_data_access" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "aiDataAccess.down.rows",
        FOUND,
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "ai_data_access") AS "found"`),
      );
      if (rows.found) {
        throw new Error(AI_DATA_ACCESS_DOWN_REFUSAL);
      }
    }
    const audit = parseFirstRow(
      "aiDataAccess.down.audit",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE "action" = ANY($1::text[])) AS "found"`,
        [AI_DATA_ACCESS_AUDIT_ACTIONS],
      ),
    );
    if (audit.found) {
      throw new Error(AI_DATA_ACCESS_DOWN_REFUSAL);
    }
    await replaceCheck(queryRunner, inList(BEFORE));
    await queryRunner.query(`DROP TABLE IF EXISTS "ai_data_access"`);
  }
}
