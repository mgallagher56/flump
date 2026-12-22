import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Exchange rates by day, for costs paid abroad in Group expenses (owner, 22 Dec 2026: "pull
 * in exchange rates via a free api"; Frankfurter, chosen on a card). No personal data.
 */
export class AddExchangeRateDays1798447100000 implements MigrationInterface {
  name = "AddExchangeRateDays1798447100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "exchange_rate_days" (
        "day" date NOT NULL,
        "rates" jsonb NOT NULL,
        "fetched_at" timestamptz NOT NULL,
        CONSTRAINT "PK_exchange_rate_days_day" PRIMARY KEY ("day")
      )
    `);
  }

  /** Every row can be fetched again. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`DROP TABLE IF EXISTS "exchange_rate_days"`);
  }
}
