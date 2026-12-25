import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * View-only access (25 Dec 2026, docs/legal/dpia-view-only-access.md):
 * - `view_accesses`: what one person lets one other person look at, and until when. The checks hold
 *   its states apart: an unopened link names no account, and anything opened has one or has ended.
 * - `audit_events` takes five new actions. Only its CHECK changes, the same way as
 *   AuditActionEmailChanged1798510000000: drop, add NOT VALID, validate, in one transaction, which
 *   is acceptable because the table is small.
 */
const CONSTRAINT = "CHK_audit_events_action";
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
  "ai_data_access.changed",
  "mcp_connection.connected",
  "mcp_connection.revoked",
  "mcp_connection.approved",
  "mcp_connection.proposals_changed",
  "household.joined",
  "household.left",
  "user.email_changed",
];
const ADDED = [
  "view_access.given",
  "view_access.changed",
  "view_access.stopped",
  "view_access.opened",
  "view_access.left",
];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const VIEW_ACCESS_DOWN_REFUSAL =
  "view-only access or its audit records exist; reverting would lose who could see whose figures";

const FOUND = z.object({ found: z.boolean() });

async function replaceCheck(queryRunner: QueryRunner, actions: Array<string>): Promise<void> {
  await queryRunner.query(`ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${CONSTRAINT}"`);
  await queryRunner.query(
    `ALTER TABLE "audit_events" ADD CONSTRAINT "${CONSTRAINT}" CHECK (${inList(actions)}) NOT VALID`,
  );
  await queryRunner.query(`ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${CONSTRAINT}"`);
}

export class AddViewAccess1798910000000 implements MigrationInterface {
  name = "AddViewAccess1798910000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "view_accesses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "giver_user_id" character varying NOT NULL,
        "viewer_user_id" character varying,
        "email" text,
        "kind" character varying(16) NOT NULL,
        "parts" text[] NOT NULL,
        "tax_years" text[] NOT NULL,
        "ends_on" date NOT NULL,
        "token_hash" character varying(64),
        "link_expires_at" timestamptz,
        "first_looked_on" date,
        "last_looked_on" date,
        "ended_on" date,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_view_accesses" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_view_accesses_kind" CHECK ("kind" IN ('accountant', 'adviser', 'other')),
        CONSTRAINT "CHK_view_accesses_parts" CHECK (
          "parts" <@ ARRAY['pay', 'accounts', 'budget']::text[]
        ),
        CONSTRAINT "CHK_view_accesses_choice" CHECK (
          cardinality("parts") + cardinality("tax_years") > 0
        ),
        CONSTRAINT "CHK_view_accesses_two_people" CHECK ("viewer_user_id" <> "giver_user_id"),
        CONSTRAINT "CHK_view_accesses_waiting" CHECK (
          "link_expires_at" IS NULL OR (
            "viewer_user_id" IS NULL AND "ended_on" IS NULL AND "first_looked_on" IS NULL
            AND "token_hash" IS NOT NULL AND "email" IS NOT NULL
          )
        ),
        CONSTRAINT "CHK_view_accesses_opened" CHECK (
          "link_expires_at" IS NOT NULL OR "viewer_user_id" IS NOT NULL OR "ended_on" IS NOT NULL
        ),
        CONSTRAINT "CHK_view_accesses_looked" CHECK (
          ("first_looked_on" IS NULL) = ("last_looked_on" IS NULL)
          AND "first_looked_on" <= "last_looked_on"
        )
      )`);
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_view_accesses_token_hash" ON "view_accesses" ("token_hash")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_view_accesses_giver" ON "view_accesses" ("giver_user_id")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_view_accesses_viewer" ON "view_accesses" ("viewer_user_id")',
    );
    await replaceCheck(queryRunner, [...BEFORE, ...ADDED]);
  }

  /** Refused while any access or audit record of one exists: the locks come before the check. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query('LOCK TABLE "view_accesses", "audit_events" IN ACCESS EXCLUSIVE MODE');
    const { found } = parseFirstRow(
      "view-access.down",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "view_accesses")
             OR EXISTS (SELECT 1 FROM "audit_events" WHERE ${inList(ADDED)}) AS "found"`,
      ),
    );
    if (found) {
      throw new Error(VIEW_ACCESS_DOWN_REFUSAL);
    }
    await queryRunner.query('DROP TABLE IF EXISTS "view_accesses"');
    await replaceCheck(queryRunner, BEFORE);
  }
}
