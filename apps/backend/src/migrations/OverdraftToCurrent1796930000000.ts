import { Logger } from "@nestjs/common";
import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";
import {
  ACCOUNTS_CHECK,
  DETAIL_TRIGGER,
  LIABILITY_TYPES_SQL as LIABILITY_TYPES_BEFORE_SQL,
  TYPE_TRIGGER,
} from "../integrity/liability-sign-backfill";
import {
  ACCOUNT_TYPE_CHECK,
  ACCOUNT_TYPES_AT_1795510100000,
} from "./AccountTypeCheck1795510100000";

/**
 * Overdraft accounts become current accounts (owner, 10 December 2026: "Convert to current
 * accounts"). An arranged overdraft is a current account below zero, with its limit in
 * `credit_limit` and its rate in `interest_rate`, so each saved Overdraft account becomes a Current
 * account with the same name, balance, history, ownership and joint share, limit, rate, monthly
 * amount and 0% end date. Nothing is merged or deleted.
 *
 * Up, in one transaction under the migration lock:
 *   1. `accounts`: type 'Overdraft' becomes 'Current'. Only the type changes, and `updated_at`,
 *      which is the account's ETag (BE-09): a client holding the old version must see the change,
 *      not a 304 or a stale edit form. The balance stays negative (a Current account keeps its
 *      sign), and `account_details` history is not touched.
 *   2. `import_batches`: a staged batch (not yet committed) may hold an account staged as
 *      "Overdraft" by the code before the import alias. It is restaged as the alias stages it
 *      today: type Current with `importedAs` "Overdraft", and its balances as minus the amount
 *      overdrawn, which is what its commit would have stored. Only a ref whose every entry is
 *      Overdraft has its balances negated: a pre-deploy batch listing one ref twice (once as
 *      Overdraft, once as another type) keeps that ref's balances as sent, since they cannot be
 *      told apart and its commit refuses the duplicate ref. Committed, reverted and expired
 *      batches are point-in-time records whose payload is cleared or never read again.
 *   3. `CHK_accounts_type` is replaced by the ten types without Overdraft. As in
 *      AccountTypeCheck1795510100000, when a row holds a type outside the ten it adds no check,
 *      logs the off-list names and goes on (that migration may have skipped the check too).
 *   4. The liability sign rule (LiabilitySignRule1794358050000) is replaced by the same rule over
 *      the list below: the accounts CHECK, and both trigger functions and their triggers. The list
 *      only shrinks, so every row already satisfies it.
 *
 * Other tables that hold an account type string: none store it as a column. `idempotency_keys`
 * may hold a replayed response naming "Overdraft" for up to IDEMPOTENCY_KEY_TTL_HOURS (24 hours);
 * it is a point-in-time copy of a past response and is left as it is. Audit events, MCP tokens,
 * household rows and snapshots store no account type.
 *
 * Down restores the old CHK_accounts_type (when every row fits it), the old accounts CHECK and the
 * old trigger functions. It leaves converted accounts as Current and restaged batches as they are:
 * no ids are recorded, because a Current account holds everything the Overdraft did and the code
 * before this migration reads it the same way (the overdraft-on-current work shipped with it).
 *
 * Counts only are logged: never ids, names or amounts. The lists are frozen here, as a migration
 * must be; account.entity.spec.ts and liability-sign-backfill.spec.ts keep them equal to the
 * contract's ACCOUNT_TYPES, the entity's checks and STORED_NEGATIVE_ACCOUNT_TYPES.
 */
export const ACCOUNT_TYPES_AT_1796930000000 = [
  "Current",
  "Saving",
  "Mortgage",
  "Loan",
  "Credit Card",
  "Owed",
  "Investment",
  "Pension",
  "Property",
  "Student Loan",
] as const;
export const LIABILITY_TYPES_AT_1796930000000 = [
  "Mortgage",
  "Credit Card",
  "Loan",
  "Student Loan",
] as const;

const sqlList = (types: ReadonlyArray<string>): string => types.map((t) => `'${t}'`).join(", ");
const TYPES_SQL = sqlList(ACCOUNT_TYPES_AT_1796930000000);
const TYPES_BEFORE_SQL = sqlList(ACCOUNT_TYPES_AT_1795510100000);
const LIABILITY_SQL = sqlList(LIABILITY_TYPES_AT_1796930000000);

/** QueryRunner.query typed by its caller, as in ../integrity/liability-sign-backfill. */
interface SqlRunner {
  query<T>(sql: string, params?: Array<unknown>): Promise<T>;
}

const DETAIL_FN = "flump_check_liability_detail_sign";
const TYPE_FN = "flump_check_liability_type_change";

export const OVERDRAFT_TYPE_CHECK_SKIPPED = `${ACCOUNT_TYPE_CHECK} not replaced; a later migration adds it once these rows are dealt with.`;

export class OverdraftToCurrent1796930000000 implements MigrationInterface {
  name = "OverdraftToCurrent1796930000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // Replacing a check takes ACCESS EXCLUSIVE on accounts; taken first, once, so no lock is
    // upgraded part way and no account changes type between the update and the checks. The
    // history trigger is replaced too, so writes to account_details wait as well. Both are small.
    await queryRunner.query(`LOCK TABLE "accounts" IN ACCESS EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "account_details" IN SHARE ROW EXCLUSIVE MODE`);

    // Counted through a CTE: TypeORM returns an UPDATE's rows and count as a pair.
    const sql: SqlRunner = queryRunner;
    const [converted] = await sql.query<Array<{ n: number }>>(
      `WITH c AS (
         UPDATE "accounts" SET "type" = 'Current', "updated_at" = now()
         WHERE "type" = 'Overdraft' RETURNING 1
       ) SELECT count(*)::int AS n FROM c`,
    );
    // The type change queues BE-05's deferred type-change check, and Postgres refuses ALTER TABLE
    // with trigger events pending: run it now (Current is no liability, so it passes).
    const typeTrigger = await sql.query<Array<unknown>>(
      `SELECT 1 FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid
       WHERE c.relname = 'accounts' AND t.tgname = $1`,
      [TYPE_TRIGGER],
    );
    if (typeTrigger.length > 0) {
      await queryRunner.query(`SET CONSTRAINTS "${TYPE_TRIGGER}" IMMEDIATE`);
    }
    const [restaged] = await sql.query<Array<{ n: number }>>(
      `WITH c AS (UPDATE "import_batches" b SET "payload" = jsonb_set(
         jsonb_set(b."payload", '{accounts}', (
           SELECT jsonb_agg(
             CASE WHEN a->>'type' = 'Overdraft'
               THEN a || '{"type": "Current", "importedAs": "Overdraft"}'::jsonb
               ELSE a END
             ORDER BY n)
           FROM jsonb_array_elements(b."payload"->'accounts') WITH ORDINALITY AS t(a, n)
         )),
         '{balances}', COALESCE((
           SELECT jsonb_agg(
             CASE WHEN jsonb_typeof(x->'value') = 'number' AND x->>'accountRef' IN (
                 SELECT a->>'ref' FROM jsonb_array_elements(b."payload"->'accounts') AS s(a)
                 WHERE a->>'type' = 'Overdraft')
               AND NOT EXISTS (
                 SELECT 1 FROM jsonb_array_elements(b."payload"->'accounts') AS o(a)
                 WHERE o.a->>'ref' = x->>'accountRef'
                   AND (o.a->>'type' IS DISTINCT FROM 'Overdraft'))
               THEN jsonb_set(x, '{value}', to_jsonb(-abs((x->>'value')::numeric)))
               ELSE x END
             ORDER BY n)
           FROM jsonb_array_elements(b."payload"->'balances') WITH ORDINALITY AS t(x, n)
         ), '[]'::jsonb))
       WHERE b."status" = 'staged'
         AND jsonb_typeof(b."payload"->'accounts') = 'array'
         AND jsonb_typeof(b."payload"->'balances') = 'array'
         AND b."payload"->'accounts' @> '[{"type": "Overdraft"}]'::jsonb
       RETURNING 1) SELECT count(*)::int AS n FROM c`,
    );
    const log = new Logger(this.name);
    log.log(
      `Overdraft accounts made current accounts: ${converted?.n ?? 0}; staged import batches restaged: ${restaged?.n ?? 0}`,
    );

    // CHK_accounts_type without Overdraft, unless a row holds a type outside the ten.
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "${ACCOUNT_TYPE_CHECK}"`,
    );
    const offList = await sql.query<Array<{ type: string }>>(
      `SELECT DISTINCT "type" FROM "accounts" WHERE "type" NOT IN (${TYPES_SQL}) ORDER BY "type" LIMIT 10`,
    );
    if (offList.length > 0) {
      // Type names, not personal data; at most ten.
      log.warn(
        `${OVERDRAFT_TYPE_CHECK_SKIPPED} Off-list types: ${offList.map((v) => JSON.stringify(v.type)).join(", ")}`,
      );
    } else {
      await queryRunner.query(
        `ALTER TABLE "accounts" ADD CONSTRAINT "${ACCOUNT_TYPE_CHECK}" CHECK ("type" IN (${TYPES_SQL}))`,
      );
    }

    await replaceLiabilityRule(queryRunner, LIABILITY_SQL);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "accounts" IN ACCESS EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "account_details" IN SHARE ROW EXCLUSIVE MODE`);

    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "${ACCOUNT_TYPE_CHECK}"`,
    );
    const sql: SqlRunner = queryRunner;
    const [outside] = await sql.query<Array<{ n: number }>>(
      `SELECT count(*)::int AS n FROM "accounts" WHERE "type" NOT IN (${TYPES_BEFORE_SQL})`,
    );
    if ((outside?.n ?? 0) === 0) {
      await queryRunner.query(
        `ALTER TABLE "accounts" ADD CONSTRAINT "${ACCOUNT_TYPE_CHECK}" CHECK ("type" IN (${TYPES_BEFORE_SQL}))`,
      );
    }

    // Converted accounts stay Current (no ids are recorded); the old, longer list holds for them.
    await replaceLiabilityRule(queryRunner, LIABILITY_TYPES_BEFORE_SQL);
  }
}

/**
 * The liability sign rule over `typesSql`: the accounts CHECK, the account_details history
 * function and the accounts type-change function, as LiabilitySignRule1794358050000 and
 * AccountIdForeignKeys1794358200000 (account_id as uuid) define them, and their two deferred
 * constraint triggers. Every row must already satisfy it.
 */
async function replaceLiabilityRule(queryRunner: QueryRunner, typesSql: string): Promise<void> {
  await queryRunner.query(`ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "${ACCOUNTS_CHECK}"`);
  await queryRunner.query(
    `ALTER TABLE "accounts" ADD CONSTRAINT "${ACCOUNTS_CHECK}"
     CHECK ("type" NOT IN (${typesSql}) OR "balance" <= 0)`,
  );

  await queryRunner.query(
    `CREATE OR REPLACE FUNCTION "${DETAIL_FN}"() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
     DECLARE
       current_value numeric;
       current_account varchar;
       account_type varchar;
     BEGIN
       SELECT d."value", d."account_id" INTO current_value, current_account
       FROM "account_details" d WHERE d."id" = NEW."id";
       -- Gone, or not positive: nothing to check (the common case costs one primary-key read).
       IF current_value IS NULL OR current_value <= 0 THEN
         RETURN NULL;
       END IF;
       IF current_account !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
         RETURN NULL;
       END IF;
       SELECT a."type" INTO account_type FROM "accounts" a WHERE a."id" = current_account::uuid;
       IF account_type IN (${typesSql}) THEN
         RAISE EXCEPTION 'liability history must be stored negative'
           USING ERRCODE = 'check_violation', CONSTRAINT = '${DETAIL_TRIGGER}';
       END IF;
       RETURN NULL;
     END $$`,
  );
  await queryRunner.query(`DROP TRIGGER IF EXISTS "${DETAIL_TRIGGER}" ON "account_details"`);
  await queryRunner.query(
    `CREATE CONSTRAINT TRIGGER "${DETAIL_TRIGGER}"
     AFTER INSERT OR UPDATE OF "value", "account_id" ON "account_details"
     DEFERRABLE INITIALLY DEFERRED
     FOR EACH ROW EXECUTE FUNCTION "${DETAIL_FN}"()`,
  );

  await queryRunner.query(
    `CREATE OR REPLACE FUNCTION "${TYPE_FN}"() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
     DECLARE
       account_type varchar;
     BEGIN
       SELECT a."type" INTO account_type FROM "accounts" a WHERE a."id" = NEW."id";
       IF account_type IN (${typesSql}) AND EXISTS (
         SELECT 1 FROM "account_details" d WHERE d."account_id" = NEW."id" AND d."value" > 0
       ) THEN
         RAISE EXCEPTION 'liability history must be stored negative'
           USING ERRCODE = 'check_violation', CONSTRAINT = '${TYPE_TRIGGER}';
       END IF;
       RETURN NULL;
     END $$`,
  );
  await queryRunner.query(`DROP TRIGGER IF EXISTS "${TYPE_TRIGGER}" ON "accounts"`);
  await queryRunner.query(
    `CREATE CONSTRAINT TRIGGER "${TYPE_TRIGGER}"
     AFTER UPDATE OF "type" ON "accounts"
     DEFERRABLE INITIALLY DEFERRED
     FOR EACH ROW EXECUTE FUNCTION "${TYPE_FN}"()`,
  );
}
