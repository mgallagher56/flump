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
import type { SweepRunner } from "../integrity/name-encryption-sweep";

/**
 * E36 H4 backfill (deploy 1, with NAME_ENCRYPTION_MODE=write): encrypts the plaintext in
 * `accounts.name`, `account_goals.label` and `mcp_tokens.name` under the name keyring, each value
 * bound to its row (`name:<table>:<id>:<column>`).
 *
 * STAGED: this file is outside src/migrations on purpose, so merging the name encryption code
 * changes no stored data and records no migration. Deploy 1 is its own PR that moves it into
 * src/migrations, after the owner's logged restore drill and with the key stored first
 * (docs/runbooks/name-encryption.md).
 *
 * - Always resolves the key itself, before the first query, and throws when it is missing (review
 *   fix 5: a separate migration step skips the env schema).
 * - Refuses with NAME_ENCRYPTION_MODE unset, changing nothing and recording nothing: the app would
 *   then show ciphertext, and a run that recorded itself without encrypting would be spent.
 * - Checks every value already in the ciphertext format first, and refuses before changing
 *   anything if one does not decrypt (review fix 1): a wrong key must never double-encrypt names.
 * - Keyset batches of 500 by id, one short transaction each, outside a migration transaction,
 *   under the session migration lock. Idempotent and reversible.
 */
export class EncryptNames1795770100000 implements MigrationInterface {
  name = "EncryptNames1795770100000";
  transaction = false;

  private readonly logger = new Logger("EncryptNames1795770100000");

  public async up(queryRunner: QueryRunner): Promise<void> {
    const ring = resolveFrozenNameKeyring(process.env);
    if (frozenNameMode(process.env) === "off") {
      throw new Error(
        "EncryptNames refused: set NAME_ENCRYPTION_MODE to write first. Nothing was changed.",
      );
    }
    await withSessionMigrationLock(queryRunner, async () => {
      refuseUndecryptable("EncryptNames", await findUndecryptable(queryRunner, ring));
      const updated = await sweepNames(queryRunner, ring, "encrypt");
      this.logger.log(`Encrypted names: ${JSON.stringify(updated)}`);
    });
  }

  /**
   * Decrypts back in the same batches (decision D5, until deploy 2). Checks first that every value
   * in the ciphertext format decrypts with the configured versions and refuses before changing
   * anything if one does not; plaintext written after `up` is left alone (review fix 7). Needs the
   * key only when there is ciphertext to decrypt.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await withSessionMigrationLock(queryRunner, async () => {
      const sqlRunner: Pick<SweepRunner, "query"> = queryRunner;
      let shaped = false;
      for (const t of NAME_TARGETS) {
        const rows = await sqlRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "${t.table}" WHERE "${t.column}" ~ '${CIPHERTEXT_SQL_PATTERN}') AS "any"`,
        );
        shaped ||= rows[0]?.any === true;
      }
      if (!shaped) {
        return;
      }
      const ring = resolveFrozenNameKeyring(process.env);
      refuseUndecryptable("EncryptNames down", await findUndecryptable(queryRunner, ring));
      const updated = await sweepNames(queryRunner, ring, "decrypt");
      this.logger.log(`Decrypted names: ${JSON.stringify(updated)}`);
    });
  }
}
