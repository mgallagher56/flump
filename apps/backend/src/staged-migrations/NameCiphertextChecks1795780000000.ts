import { Logger } from "@nestjs/common";
import type { MigrationInterface, QueryRunner } from "typeorm";
import { withSessionMigrationLock } from "../config/migration-lock";
import {
  CIPHERTEXT_SQL_PATTERN,
  findUndecryptable,
  frozenNameMode,
  NAME_TARGETS,
  refuseUndecryptable,
  resolveFrozenNameKeyring,
  sweepNames,
} from "../integrity/name-encryption-sweep";
import type { NameTarget } from "../integrity/name-encryption-sweep";

/** The CHECK constraint on each protected column: empty, null, or the ciphertext format. */
const NAME_CIPHERTEXT_CHECKS: ReadonlyArray<{
  target: NameTarget;
  name: string;
  sql: string;
}> = NAME_TARGETS.map((target) => ({
  target,
  name: `CHK_${target.table}_${target.column}_encrypted`,
  sql: `"${target.column}" = '' OR "${target.column}" ~ '${CIPHERTEXT_SQL_PATTERN}'`,
}));

/**
 * E36 H4, deploy 2 (decision D6 as changed by review fix 9: strict mode plus the CHECK constraints).
 *
 * STAGED: this file is outside src/migrations on purpose, so deploy 1 (write mode and the backfill)
 * can never run it. Deploy 2 is its own PR that moves it into src/migrations, declares the three
 * checks on the entities (as account.entity.ts does for its checks) and sets
 * NAME_ENCRYPTION_MODE=strict, after the quiet period. That PR also has to make every test fixture
 * that writes a name by raw SQL go through writeName, since the checks then hold in test databases.
 *
 * Steps, under the session migration lock:
 * 1. Refuses unless NAME_ENCRYPTION_MODE is write or strict (with the mode unset the app would write
 *    plaintext and every write would fail the check) and the key resolves.
 * 2. Refuses before changing anything if any ciphertext does not decrypt (review fix 1).
 * 3. Adds each check NOT VALID: from here no plaintext can be written, whatever build is serving.
 * 4. A final sweep encrypts the plaintext an older build wrote behind the backfill's cursor during
 *    the rollout (review fix 6).
 * 5. VALIDATE, which then cannot fail on plaintext. On any failure the checks it added are dropped.
 */
export class NameCiphertextChecks1795780000000 implements MigrationInterface {
  name = "NameCiphertextChecks1795780000000";
  transaction = false;

  private readonly logger = new Logger("NameCiphertextChecks1795780000000");

  public async up(queryRunner: QueryRunner): Promise<void> {
    if (frozenNameMode(process.env) === "off") {
      throw new Error(
        "NameCiphertextChecks refused: set NAME_ENCRYPTION_MODE to strict (or write) first. Nothing was changed.",
      );
    }
    const ring = resolveFrozenNameKeyring(process.env);
    await withSessionMigrationLock(queryRunner, async () => {
      refuseUndecryptable("NameCiphertextChecks", await findUndecryptable(queryRunner, ring));
      try {
        for (const check of NAME_CIPHERTEXT_CHECKS) {
          await queryRunner.query(
            `ALTER TABLE "${check.target.table}" DROP CONSTRAINT IF EXISTS "${check.name}"`,
          );
          await queryRunner.query(
            `ALTER TABLE "${check.target.table}" ADD CONSTRAINT "${check.name}" CHECK (${check.sql}) NOT VALID`,
          );
        }
        const swept = await sweepNames(queryRunner, ring, "encrypt");
        this.logger.log(`Final sweep encrypted: ${JSON.stringify(swept)}`);
        for (const check of NAME_CIPHERTEXT_CHECKS) {
          await queryRunner.query(
            `ALTER TABLE "${check.target.table}" VALIDATE CONSTRAINT "${check.name}"`,
          );
        }
      } catch (error) {
        await this.dropChecks(queryRunner);
        throw error;
      }
    });
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await withSessionMigrationLock(queryRunner, () => this.dropChecks(queryRunner));
  }

  private async dropChecks(queryRunner: QueryRunner): Promise<void> {
    for (const check of NAME_CIPHERTEXT_CHECKS) {
      await queryRunner.query(
        `ALTER TABLE "${check.target.table}" DROP CONSTRAINT IF EXISTS "${check.name}"`,
      );
    }
  }
}
