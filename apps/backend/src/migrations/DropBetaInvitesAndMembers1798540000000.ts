import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Invite links and the list of people who joined through one, for the invite-only beta that ended
 * on 23 December 2026. Nothing reads them now, so the rows go with the tables (owner, 23 December
 * 2026). The code before this one reads both tables, so rolling back to it needs this migration
 * reverted first, from a build that has it. While a deploy swaps over, the old code refuses people
 * not named in its settings, exports and deletions; nobody but the owner has an account.
 */
export class DropBetaInvitesAndMembers1798540000000 implements MigrationInterface {
  name = "DropBetaInvitesAndMembers1798540000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`DROP TABLE IF EXISTS "beta_members"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "beta_invites"`);
  }

  /** The tables as AddBetaInvitesAndMembers1795590000000 made them. Their rows do not come back. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "beta_invites" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "token_hash" character varying NOT NULL,
        "label" character varying(60),
        "created_by" character varying NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "expires_at" timestamptz NOT NULL,
        "redeemed_by_user_id" character varying,
        "redeemed_at" timestamptz,
        "revoked_at" timestamptz,
        CONSTRAINT "PK_beta_invites_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_beta_invites_token_hash" UNIQUE ("token_hash"),
        CONSTRAINT "CHK_beta_invites_redeemed" CHECK (("redeemed_at" IS NULL) OR ("redeemed_at" IS NOT NULL AND "revoked_at" IS NULL))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_beta_invites_created_at" ON "beta_invites" ("created_at")`,
    );
    // Erasure blanks the invite a user redeemed: a lookup by redeemed_by_user_id.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_beta_invites_redeemed_by" ON "beta_invites" ("redeemed_by_user_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "beta_members" (
        "user_id" character varying NOT NULL,
        "invite_id" uuid,
        "added_at" timestamptz NOT NULL DEFAULT now(),
        "removed_at" timestamptz,
        CONSTRAINT "PK_beta_members_user_id" PRIMARY KEY ("user_id"),
        CONSTRAINT "FK_beta_members_invite_id" FOREIGN KEY ("invite_id")
          REFERENCES "beta_invites" ("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_beta_members_invite_id" ON "beta_members" ("invite_id")`,
    );
  }
}
