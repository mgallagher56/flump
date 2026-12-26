import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

export const SIGN_UP_ADVERTS_DOWN_REFUSAL =
  "sign_up_adverts has rows; reverting would lose which adverts people came from and what they accepted";

/** The advert that brought each person to their account (26 Dec 2026). One new, empty table. */
export class AddSignUpAdverts1799040000000 implements MigrationInterface {
  name = "AddSignUpAdverts1799040000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "sign_up_adverts" (
        "user_id" character varying NOT NULL,
        "advert" character varying(40) NOT NULL,
        "accepted" boolean NOT NULL,
        "saved_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_sign_up_adverts" PRIMARY KEY ("user_id")
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    const { present } = parseFirstRow(
      "signUpAdverts.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"sign_up_adverts"') IS NOT NULL AS "present"`),
    );
    if (!present) {
      return;
    }
    await queryRunner.query('LOCK TABLE "sign_up_adverts" IN ACCESS EXCLUSIVE MODE');
    const { found } = parseFirstRow(
      "signUpAdverts.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query('SELECT EXISTS (SELECT 1 FROM "sign_up_adverts") AS "found"'),
    );
    if (found) {
      throw new Error(SIGN_UP_ADVERTS_DOWN_REFUSAL);
    }
    await queryRunner.query('DROP TABLE "sign_up_adverts"');
  }
}
