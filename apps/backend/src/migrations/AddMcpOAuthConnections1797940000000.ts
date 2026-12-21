import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * OAuth sign-in for AI apps (owner, 20 Dec 2026: connect with ChatGPT and Claude).
 * - `mcp_oauth_connections`: one row per AI app authorization a person has used (user, OAuth client
 *   and the hashed AuthKit `sid`, unique together). Revoking sets `revoked_at` and keeps the row, so
 *   the authorization stays refused while AuthKit still issues tokens for it. Deleted with the
 *   account; a financial data reset revokes every row and keeps it.
 * - `agent_audit_events.connection_id`: the connection behind an audited tool call (null for a PAT),
 *   nullable, no default, so adding it rewrites nothing.
 * - `audit_events` gains `mcp_connection.connected` and `mcp_connection.revoked`. The CHECK is
 *   replaced as in AddAiDataAccess1797930000000: drop, add NOT VALID, validate, in one transaction,
 *   which is acceptable because audit_events is small.
 *
 * The lists below are fixed history: they must not follow AUDIT_ACTIONS as it grows.
 */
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
  "ai_data_access.changed",
];
export const MCP_CONNECTION_AUDIT_ACTIONS = ["mcp_connection.connected", "mcp_connection.revoked"];
const AFTER = [...BEFORE, ...MCP_CONNECTION_AUDIT_ACTIONS];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const MCP_OAUTH_CONNECTIONS_DOWN_REFUSAL =
  "mcp_oauth_connections or their audit rows exist; reverting would forget revoked AI connections or delete audit history";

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

export class AddMcpOAuthConnections1797940000000 implements MigrationInterface {
  name = "AddMcpOAuthConnections1797940000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "mcp_oauth_connections" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "client_id" character varying(512) NOT NULL,
        "client_name" character varying(128),
        "session_key" character(64) NOT NULL,
        "scopes" text NOT NULL DEFAULT '',
        "last_used_at" timestamptz,
        "total_tool_calls" integer NOT NULL DEFAULT 0,
        "revoked_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_mcp_oauth_connections_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_mcp_oauth_connections_calls" CHECK ("total_tool_calls" >= 0)
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_mcp_oauth_connections_authorization" ON "mcp_oauth_connections" ("user_id", "client_id", "session_key")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_mcp_oauth_connections_user_created" ON "mcp_oauth_connections" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `ALTER TABLE "agent_audit_events" ADD COLUMN IF NOT EXISTS "connection_id" uuid`,
    );
    await replaceCheck(queryRunner, inList(AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Reverting would forget which AI connections the person revoked (their tokens would work
    // again on a later re-apply) or leave audit rows the older CHECK refuses. While any row exists
    // the revert is refused unchanged; the locks are taken before the checks.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    const present = parseFirstRow(
      "mcpOAuthConnections.down.table",
      PRESENT,
      await queryRunner.query(
        `SELECT to_regclass('"mcp_oauth_connections"') IS NOT NULL AS "present"`,
      ),
    );
    if (present.present) {
      await queryRunner.query(`LOCK TABLE "mcp_oauth_connections" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "mcpOAuthConnections.down.rows",
        FOUND,
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "mcp_oauth_connections") AS "found"`),
      );
      if (rows.found) {
        throw new Error(MCP_OAUTH_CONNECTIONS_DOWN_REFUSAL);
      }
    }
    const audit = parseFirstRow(
      "mcpOAuthConnections.down.audit",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE "action" = ANY($1::text[])) AS "found"`,
        [MCP_CONNECTION_AUDIT_ACTIONS],
      ),
    );
    if (audit.found) {
      throw new Error(MCP_OAUTH_CONNECTIONS_DOWN_REFUSAL);
    }
    await replaceCheck(queryRunner, inList(BEFORE));
    // Audit rows written by an OAuth connection lose only which connection made them.
    await queryRunner.query(
      `ALTER TABLE "agent_audit_events" DROP COLUMN IF EXISTS "connection_id"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "mcp_oauth_connections"`);
  }
}
