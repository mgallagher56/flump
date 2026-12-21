import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Every AI app connected through Flump sign-in waits for the person's approval in Flump (security
 * review of OAuth sign-in, 21 Dec 2026).
 * - `mcp_oauth_connections.approved_at`: null while the connection waits for approval. Nullable, no
 *   default, so every existing row starts waiting: a connection made before approval existed is
 *   approved again in Flump before it can read anything.
 * - `mcp_oauth_connections.allow_proposals`: whether the app may propose changes for the person to
 *   review, set by the person in Flump. Off by default, so existing rows are off.
 * - `mcp_oauth_connections.updated_at`: the version an edit is checked against (If-Match). Existing
 *   rows take their `created_at`.
 * - `audit_events` gains `mcp_connection.approved` and `mcp_connection.proposals_changed`. The CHECK
 *   is replaced as in AddMcpOAuthConnections1797940000000.
 *
 * The lists below are fixed history: they must not follow AUDIT_ACTIONS as it grows.
 */
const AUDIT_ACTION_CONSTRAINT = "CHK_audit_events_action";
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
];
export const MCP_CONNECTION_APPROVAL_AUDIT_ACTIONS = [
  "mcp_connection.approved",
  "mcp_connection.proposals_changed",
];
const AFTER = [...BEFORE, ...MCP_CONNECTION_APPROVAL_AUDIT_ACTIONS];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const MCP_OAUTH_APPROVAL_DOWN_REFUSAL =
  "an AI connection was approved or allowed to propose changes; reverting would forget the approval";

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

export class ApproveMcpOAuthConnections1797950000000 implements MigrationInterface {
  name = "ApproveMcpOAuthConnections1797950000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" ADD COLUMN IF NOT EXISTS "approved_at" timestamptz`,
    );
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" ADD COLUMN IF NOT EXISTS "allow_proposals" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" ADD COLUMN IF NOT EXISTS "updated_at" timestamptz`,
    );
    await queryRunner.query(
      `UPDATE "mcp_oauth_connections" SET "updated_at" = "created_at" WHERE "updated_at" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" ALTER COLUMN "updated_at" SET DEFAULT now()`,
    );
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" ALTER COLUMN "updated_at" SET NOT NULL`,
    );
    await replaceCheck(queryRunner, inList(AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Reverting would forget which connections the person approved or let propose changes, and
    // leave audit rows the older CHECK refuses: refused unchanged while any exist.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "mcp_oauth_connections" IN ACCESS EXCLUSIVE MODE`);
    const approved = parseFirstRow(
      "mcpOAuthApproval.down.rows",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "mcp_oauth_connections" WHERE "approved_at" IS NOT NULL OR "allow_proposals") AS "found"`,
      ),
    );
    const audit = parseFirstRow(
      "mcpOAuthApproval.down.audit",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE "action" = ANY($1::text[])) AS "found"`,
        [MCP_CONNECTION_APPROVAL_AUDIT_ACTIONS],
      ),
    );
    if (approved.found || audit.found) {
      throw new Error(MCP_OAUTH_APPROVAL_DOWN_REFUSAL);
    }
    await replaceCheck(queryRunner, inList(BEFORE));
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" DROP COLUMN IF EXISTS "updated_at"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" DROP COLUMN IF EXISTS "allow_proposals"`,
    );
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" DROP COLUMN IF EXISTS "approved_at"`,
    );
  }
}
