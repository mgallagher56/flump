import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Rollout flags (owner choice 12 Dec 2026, a home-built table): `feature_states` holds the state
 * the owner set for an area (`off`, `testers` or `on`). An area with no row takes its default from
 * `features/feature-defaults.ts`, so this migration adds no rows and changes nothing for anyone.
 * No user id: who counts as a tester comes from `BETA_ADMIN_USER_IDS`.
 */
export const FEATURE_STATES_DOWN_REFUSAL =
  "feature_states has rows; reverting would put every area back to its default state";

export class FeatureStates1797200000000 implements MigrationInterface {
  name = "FeatureStates1797200000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "feature_states" (
        "key" character varying(64) NOT NULL,
        "state" character varying(8) NOT NULL,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_feature_states_key" PRIMARY KEY ("key"),
        CONSTRAINT "CHK_feature_states_state" CHECK ("state" IN ('off', 'testers', 'on'))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would undo every state the owner set, switching areas back to their
    // defaults without anyone choosing it. While any row exists the revert is refused unchanged;
    // the lock is taken before the check, so nothing is written in between.
    const table = parseFirstRow(
      "features.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"feature_states"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "feature_states" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "features.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "feature_states") AS "found"`),
      );
      if (rows.found) {
        throw new Error(FEATURE_STATES_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "feature_states"`);
  }
}
