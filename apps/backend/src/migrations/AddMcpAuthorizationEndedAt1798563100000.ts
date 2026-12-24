import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * `mcp_oauth_connections.authorization_ended_at`: when WorkOS confirmed that the authorization
 * behind a disconnected AI app ended. Nullable, no default, so every connection disconnected before
 * this is still to be ended, which happens on that app's next refused call. Reverting only forgets
 * which were ended, so each may be ended once more.
 */
export class AddMcpAuthorizationEndedAt1798563100000 implements MigrationInterface {
  name = "AddMcpAuthorizationEndedAt1798563100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" ADD COLUMN IF NOT EXISTS "authorization_ended_at" timestamptz`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "mcp_oauth_connections" DROP COLUMN IF EXISTS "authorization_ended_at"`,
    );
  }
}
