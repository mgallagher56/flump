import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";
import type { SweepRunner } from "../integrity/name-encryption-sweep";

/** The plaintext limit of the API contract (packages/api-contract accounts.ts), and the old width. */
export const GOAL_LABEL_OLD_WIDTH = 120;

/**
 * E36 H4: widens `account_goals.label` from varchar(120) to text before names are encrypted. A
 * 120-character label of 4-byte characters is 480 bytes, about 1,020 hex characters encrypted.
 * The 120-character limit stays in the API contract. Safe at any time: the app reads both widths.
 */
export class WidenAccountGoalLabel1795770000000 implements MigrationInterface {
  name = "WidenAccountGoalLabel1795770000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "account_goals" ALTER COLUMN "label" TYPE text`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Restored only when every label fits, so nothing is cut. Revert EncryptNames first: its down
    // turns the labels back into plaintext of at most 120 characters.
    const sqlRunner: Pick<SweepRunner, "query"> = queryRunner;
    const rows = await sqlRunner.query(
      `SELECT count(*)::int AS "n" FROM "account_goals" WHERE char_length("label") > ${GOAL_LABEL_OLD_WIDTH}`,
    );
    const tooLong = Number(rows[0]?.n ?? 0);
    if (tooLong > 0) {
      throw new Error(
        `WidenAccountGoalLabel down refused: ${tooLong} account_goals.label values are longer than ${GOAL_LABEL_OLD_WIDTH} characters (revert EncryptNames1795770100000 first). Nothing was changed.`,
      );
    }
    await queryRunner.query(
      `ALTER TABLE "account_goals" ALTER COLUMN "label" TYPE varchar(${GOAL_LABEL_OLD_WIDTH})`,
    );
  }
}
