import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * An approved AI app may propose changes, which the person reviews before anything is saved (owner,
 * 24 Dec 2026: "Yes, remove it", of the switch that asked). Approving now turns it on, so the apps
 * approved before are turned on here, each with an audit event by the system. `updated_at` moves, as
 * for any edit. Reverting changes nothing: which apps had it on before is not kept, and the older
 * code still honours the value.
 */
export class ApprovedMcpAppsPropose1798563200000 implements MigrationInterface {
  name = "ApprovedMcpAppsPropose1798563200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `WITH "changed" AS (
         UPDATE "mcp_oauth_connections" SET "allow_proposals" = true, "updated_at" = now()
         WHERE "approved_at" IS NOT NULL AND "revoked_at" IS NULL AND NOT "allow_proposals"
         RETURNING "id", "user_id"
       )
       INSERT INTO "audit_events" ("user_id", "action", "actor_type", "target_id", "metadata")
       SELECT "user_id", 'mcp_connection.proposals_changed', 'system', "id", '{"allowStaging": true}'::jsonb
       FROM "changed"`,
    );
  }

  public async down(): Promise<void> {}
}
