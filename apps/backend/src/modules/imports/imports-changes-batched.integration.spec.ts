import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { ConflictException } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager, Logger } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import type { ChangeHandlers } from "../../changes/change-registry";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import type { JsonValue, StagedChange, UndoEntry } from "../../entities/import-batch.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { balanceHandler } from "../snapshots/balance-change.handler";
import { applyChanges, revertChanges, validateChanges } from "./changes/changes.service-helpers";
import { lockUser } from "./import-helpers";
import type { StageChangesInput } from "./imports.types";

// A change set's balances commit and undo in batches (balance-batch-writes.ts). These pin the
// batches to the one-value writes they replace: the same change set, on the same records of two
// users, committed and undone once through the batch hooks and once one value at a time (the
// balance handler without its batch hooks), leaves the same values, balances, versions and undo
// data, and refuses the same change. Real Postgres only; this suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_batched_test \
//     bunx vitest run src/modules/imports/imports-changes-batched.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const BATCHED_USER = "owner-batched";
const ONE_BY_ONE_USER = "owner-one-by-one";

/** The balance handler without its batch hooks: every value through the one-value writes. */
const {
  preload: _preload,
  applyAdds: _applyAdds,
  applyEdits: _applyEdits,
  applyDeletes: _applyDeletes,
  revertBatch: _revertBatch,
  ...oneByOneBalances
} = balanceHandler;
const ONE_BY_ONE: ChangeHandlers = {
  ...CHANGE_HANDLERS_FOR_TESTS,
  balance: oneByOneBalances,
};

type StagedRow = StageChangesInput["changes"][number];

/** Counts the queries TypeORM sends. */
class QueryCounter implements Logger {
  count = 0;
  logQuery() {
    this.count++;
  }
  logQueryError() {}
  logQuerySlow() {}
  logSchemaBuild() {}
  logMigration() {}
  log() {}
}

interface Seeded {
  /** Account ids by name. */
  accounts: Map<string, string>;
  /** Month-end value ids and versions by `name:YYYY-MM`. */
  values: Map<string, { id: number; updatedAt: Date }>;
  accountVersions: Map<string, Date>;
}

const ym = (year: number, month: number) => `${year}-${String(month).padStart(2, "0")}`;

/** The change set, as an agent would stage it against `seeded`. */
const changeSet = (seeded: Seeded): Array<StagedRow> => {
  const account = (name: string) => must(seeded.accounts.get(name), name);
  const value = (key: string) => must(seeded.values.get(key), key);
  const edit = (ref: string, key: string, to: number): StagedRow => ({
    ref,
    kind: "balance",
    action: "edit",
    targetId: String(value(key).id),
    version: etagFor(value(key).updatedAt),
    fields: { value: to },
  });
  const remove = (ref: string, key: string): StagedRow => ({
    ref,
    kind: "balance",
    action: "delete",
    targetId: String(value(key).id),
  });
  const add = (ref: string, name: string, month: string, to: number): StagedRow => ({
    ref,
    kind: "balance",
    action: "add",
    fields: { accountId: account(name), month, value: to },
  });
  return [
    {
      ref: "retype",
      kind: "account",
      action: "edit",
      targetId: account("Retype"),
      version: etagFor(must(seeded.accountVersions.get("Retype"), "Retype")),
      fields: { type: "Loan" },
    },
    edit("saver-mar", "Saver:2020-03", 333),
    edit("saver-dec", "Saver:2020-12", 1500),
    remove("saver-nov", "Saver:2020-11"),
    add("saver-feb-21", "Saver", "2021-02", 2100),
    add("saver-may-19", "Saver", "2019-05", 50),
    remove("second-jun", "Second:2021-06"),
    remove("second-may", "Second:2021-05"),
    edit("second-jan", "Second:2021-01", 10),
    edit("loan-feb", "Loan:2020-02", 4000),
    add("loan-aug", "Loan", "2020-08", 4200),
    edit("retype-feb", "Retype:2022-02", 222),
    add("empty-jan", "Empty", "2023-01", 10),
    add("empty-feb", "Empty", "2023-02", 20),
    edit("typed-mar", "Typed:2020-03", 350),
    remove("typed-delete-feb", "Typed delete:2020-02"),
  ];
};

/** The queries of the last inTransaction call. */
let queries = 0;
/**
 * Handlers whose checks pass every staged balance, as a check that ran before another request
 * changed a value would: the write itself then meets the change.
 */
const racing = (handlers: ChangeHandlers): ChangeHandlers => {
  const balance = handlers.balance;
  const { preload: _preloadRead, ...unread } = balance;
  return {
    ...handlers,
    balance: {
      ...unread,
      async loadForStage(em, userId, targetId, scope) {
        const load = await balance.loadForStage(em, userId, targetId, scope);
        const staged = scope?.changes.find((c) => c.kind === "balance" && c.targetId === targetId);
        return load && staged?.baseEtag ? { ...load, etag: staged.baseEtag } : load;
      },
    },
  };
};

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "batched balance commits and undos match the one-value writes (real Postgres)",
  { timeout: 120_000 },
  () => {
    let ds: DataSource;
    const counter = new QueryCounter();

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
        logger: counter,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    /**
     * The same accounts and months for a user. "Saver" holds a balance saved since its newest
     * month (900, newest 1,200); "Empty" has no month yet; "Loan" is stored negative; "Retype"
     * becomes a loan in the change set, which re-signs its months (and moves their versions).
     */
    const seed = async (userId: string): Promise<Seeded> => {
      const plan: Array<{
        name: string;
        type: string;
        balance: number;
        months: Array<[number, number, number]>;
      }> = [
        {
          name: "Saver",
          type: "Saving",
          balance: 900,
          months: Array.from({ length: 12 }, (_, i) => [2020, i + 1, 100 * (i + 1)]),
        },
        {
          name: "Second",
          type: "Saving",
          balance: 600,
          months: Array.from({ length: 6 }, (_, i) => [2021, i + 1, 100 * (i + 1)]),
        },
        {
          name: "Loan",
          type: "Loan",
          balance: -5000,
          months: Array.from({ length: 6 }, (_, i) => [2020, i + 1, -5000 + 100 * i]),
        },
        {
          name: "Retype",
          type: "Saving",
          balance: 300,
          months: [
            [2022, 1, 100],
            [2022, 2, 200],
            [2022, 3, 300],
          ],
        },
        { name: "Empty", type: "Saving", balance: 75, months: [] },
        // Balances saved since their newest month, which only an edit and a delete move.
        {
          name: "Typed",
          type: "Saving",
          balance: 777,
          months: [
            [2020, 1, 100],
            [2020, 2, 200],
            [2020, 3, 300],
          ],
        },
        {
          name: "Typed delete",
          type: "Saving",
          balance: 888,
          months: [
            [2020, 1, 100],
            [2020, 2, 200],
          ],
        },
      ];
      const seeded: Seeded = { accounts: new Map(), values: new Map(), accountVersions: new Map() };
      for (const account of plan) {
        const [row] = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, $2, $3, $4, 'GBP') RETURNING id`,
          [userId, account.name, account.type, account.balance],
        );
        seeded.accounts.set(account.name, row.id);
        for (const [year, month, value] of account.months) {
          await ds.query(
            `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
             VALUES ($1, $2, $3, $4, $5, make_date($3, $4, 1) + interval '1 month' - interval '1 day', 'manual')`,
            [row.id, userId, year, month, value],
          );
        }
      }
      const values: Array<{
        id: number;
        name: string;
        year: number;
        month: number;
        updatedAt: Date;
      }> = await ds.query(
        `SELECT d.id, a.name, d.year, d.month, d.updated_at AS "updatedAt"
             FROM account_details d JOIN accounts a ON a.id = d.account_id WHERE d.user_id = $1`,
        [userId],
      );
      for (const value of values) {
        seeded.values.set(`${value.name}:${ym(value.year, value.month)}`, value);
      }
      const accounts: Array<{ name: string; updatedAt: Date }> = await ds.query(
        `SELECT name, updated_at AS "updatedAt" FROM accounts WHERE user_id = $1`,
        [userId],
      );
      for (const account of accounts) {
        seeded.accountVersions.set(account.name, account.updatedAt);
      }
      return seeded;
    };

    const inTransaction = async <T>(userId: string, work: (m: EntityManager) => Promise<T>) => {
      const start = counter.count;
      try {
        return await ds.transaction(async (m) => {
          await lockUser(m, userId);
          return work(m);
        });
      } finally {
        queries = counter.count - start;
      }
    };

    const stage = async (userId: string, rows: Array<StagedRow>): Promise<Array<StagedChange>> =>
      inTransaction(userId, async (m) => {
        const { accepted, errors } = await validateChanges(ONE_BY_ONE, m, userId, [], rows);
        expect(errors).toEqual([]);
        return accepted;
      });

    /**
     * A user's accounts and months as comparable text: ids become names and months, and each
     * version becomes whether it moved since `since` (or the version an undo entry names).
     */
    const state = async (userId: string, since: Seeded) => {
      const accounts: Array<{ name: string; type: string; balance: string; updatedAt: Date }> =
        await ds.query(
          `SELECT name, type, balance::text AS balance, updated_at AS "updatedAt"
             FROM accounts WHERE user_id = $1 ORDER BY name`,
          [userId],
        );
      const values: Array<{
        name: string;
        year: number;
        month: number;
        value: string;
        source: string;
        asOfDate: string;
        batch: string | null;
        updatedAt: Date;
      }> = await ds.query(
        `SELECT a.name, d.year, d.month, d.value::text AS value, d.source,
                to_char(d.as_of_date, 'YYYY-MM-DD') AS "asOfDate", d.import_batch_id AS batch,
                d.updated_at AS "updatedAt"
           FROM account_details d JOIN accounts a ON a.id = d.account_id
          WHERE d.user_id = $1 ORDER BY a.name, d.year, d.month`,
        [userId],
      );
      return {
        accounts: accounts.map((a) => ({
          name: a.name,
          type: a.type,
          balance: a.balance,
          moved:
            a.updatedAt.getTime() !== must(since.accountVersions.get(a.name), a.name).getTime(),
        })),
        values: values.map((v) => {
          const key = `${v.name}:${ym(v.year, v.month)}`;
          const before = since.values.get(key);
          return {
            key,
            value: v.value,
            source: v.source,
            asOfDate: v.asOfDate,
            batch: v.batch,
            moved: before === undefined || before.updatedAt.getTime() !== v.updatedAt.getTime(),
          };
        }),
      };
    };

    /** Undo entries as comparable data: ids become names and months, versions become checks. */
    const undoData = async (userId: string, seeded: Seeded, entries: ReadonlyArray<UndoEntry>) => {
      const names = new Map([...seeded.accounts].map(([name, id]) => [id, name]));
      const current: Array<{
        id: number;
        name: string;
        year: number;
        month: number;
        updatedAt: Date;
      }> = await ds.query(
        `SELECT d.id, a.name, d.year, d.month, d.updated_at AS "updatedAt"
             FROM account_details d JOIN accounts a ON a.id = d.account_id WHERE d.user_id = $1`,
        [userId],
      );
      const byId = new Map(current.map((row) => [String(row.id), row]));
      const accountRows: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `SELECT id, updated_at AS "updatedAt" FROM accounts WHERE user_id = $1`,
        [userId],
      );
      const accountVersions = new Map(accountRows.map((row) => [row.id, row.updatedAt]));
      const plain = (value: JsonValue): JsonValue => {
        if (Array.isArray(value)) {
          return value.map(plain);
        }
        if (value !== null && typeof value === "object") {
          return Object.fromEntries(
            Object.entries(value)
              .filter(([key]) => key !== "id")
              .map(([key, inner]) => [
                key,
                key === "accountId" && typeof inner === "string"
                  ? (names.get(inner) ?? inner)
                  : key === "version"
                    ? "version"
                    : plain(inner),
              ]),
          );
        }
        return value;
      };
      return entries.map((entry) => {
        const value = entry.kind === "balance" ? byId.get(entry.targetId) : undefined;
        const version =
          entry.kind === "balance" ? value?.updatedAt : accountVersions.get(entry.targetId);
        return {
          ref: entry.ref,
          kind: entry.kind,
          action: entry.action,
          target:
            entry.kind === "balance"
              ? value
                ? `${value.name}:${ym(value.year, value.month)}`
                : "deleted"
              : names.get(entry.targetId),
          // The version the undo will claim is the record's version at the end of the commit.
          writtenIsCurrent:
            entry.writtenEtag === null
              ? null
              : entry.writtenEtag === etagFor(must(version, "version")),
          snapshot: plain(entry.snapshot),
        };
      });
    };

    it("commits and undoes the same values, balances, versions and undo data as one value at a time", async () => {
      const batchedSeed = await seed(BATCHED_USER);
      const oneSeed = await seed(ONE_BY_ONE_USER);
      const batchedSet = await stage(BATCHED_USER, changeSet(batchedSeed));
      const oneSet = await stage(ONE_BY_ONE_USER, changeSet(oneSeed));

      const batchedUndo = await inTransaction(BATCHED_USER, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_USER, batchedSet),
      );
      const batchedCommitQueries = queries;
      const oneUndo = await inTransaction(ONE_BY_ONE_USER, (m) =>
        applyChanges(ONE_BY_ONE, m, ONE_BY_ONE_USER, oneSet),
      );
      // The batches ran: the 15 balances cost a few queries in all, not about seven each.
      expect(batchedCommitQueries).toBeLessThan(queries / 2);
      const committed = await state(BATCHED_USER, batchedSeed);
      expect(committed).toEqual(await state(ONE_BY_ONE_USER, oneSeed));
      expect(await undoData(BATCHED_USER, batchedSeed, batchedUndo)).toEqual(
        await undoData(ONE_BY_ONE_USER, oneSeed, oneUndo),
      );
      // Worked by hand. Saver: the add of February 2021 is its newest month, so its balance follows
      // it (2,100). Second: June and May 2021 are deleted, so April (400) is its newest. Loan:
      // August 2020 is added as -4,200 (a loan is stored negative), its newest month. Retype: the
      // type change re-signs its months negative, and the February edit stores 222 as -222; March
      // (-300) stays its newest. Empty: February 2023 (20) is its newest month.
      // Typed: its March edit (350) is its newest month. Typed delete: January (100) is left.
      expect(committed.accounts.map((a) => [a.name, a.balance])).toEqual([
        ["Empty", "20.00"],
        ["Loan", "-4200.00"],
        ["Retype", "-300.00"],
        ["Saver", "2100.00"],
        ["Second", "400.00"],
        ["Typed", "350.00"],
        ["Typed delete", "100.00"],
      ]);
      // The add's undo keeps the balance before it and after: adds commit first, so Saver's
      // first add found the balance saved since its newest month (900) and left February 2021's
      // 2,100. The December edit after it then left the balance at 2,100 (February 2021 stays
      // the newest month).
      const snapshotOf = (ref: string) => batchedUndo.find((entry) => entry.ref === ref)?.snapshot;
      expect(snapshotOf("saver-feb-21")).toEqual({
        balanceBefore: "900.00",
        balanceAfter: "2100.00",
      });
      expect(snapshotOf("saver-dec")).toMatchObject({
        value: 1200,
        balanceBefore: "2100.00",
        balanceAfter: "2100.00",
      });

      const batchedRevert = await inTransaction(BATCHED_USER, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_USER, batchedUndo),
      );
      const batchedRevertQueries = queries;
      const oneRevert = await inTransaction(ONE_BY_ONE_USER, (m) =>
        revertChanges(ONE_BY_ONE, m, ONE_BY_ONE_USER, oneUndo),
      );
      // The batch undo ran, and did not fall back to one value at a time.
      expect(batchedRevertQueries).toBeLessThan(queries / 2);
      expect(batchedRevert).toEqual(oneRevert);
      // Every change goes back: 5 adds removed, 11 edits and deletes restored (with the type).
      expect(batchedRevert).toEqual({ restored: 11, removed: 5, kept: 0 });
      const reverted = await state(BATCHED_USER, batchedSeed);
      expect(reverted).toEqual(await state(ONE_BY_ONE_USER, oneSeed));
      // Each balance is back where it was, Saver's, Typed's and Typed delete's at the balance
      // saved since their newest month (900, 777, 888), not the month put back (1,200, 300, 200).
      expect(reverted.accounts.map((a) => [a.name, a.balance])).toEqual([
        ["Empty", "75.00"],
        ["Loan", "-5000.00"],
        ["Retype", "300.00"],
        ["Saver", "900.00"],
        ["Second", "600.00"],
        ["Typed", "777.00"],
        ["Typed delete", "888.00"],
      ]);
    });

    it("keeps, on undo, every value and balance changed since, as one value at a time does", async () => {
      const results = [];
      for (const [userId, handlers] of [
        [BATCHED_USER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_USER, ONE_BY_ONE],
      ] as const) {
        const seeded = await seed(userId);
        const staged = await stage(userId, changeSet(seeded));
        const undo = await inTransaction(userId, (m) => applyChanges(handlers, m, userId, staged));
        const id = (name: string) => must(seeded.accounts.get(name), name);
        // Since the commit: an edited month changed again, an added month changed, the month of a
        // deleted value recorded again, and Second's balance saved by hand.
        await ds.query(
          `UPDATE account_details SET value = 444, updated_at = now() + interval '1 second'
            WHERE account_id = $1 AND year = 2020 AND month = 3`,
          [id("Saver")],
        );
        await ds.query(
          `UPDATE account_details SET value = 11, updated_at = now() + interval '1 second'
            WHERE account_id = $1 AND year = 2023 AND month = 1`,
          [id("Empty")],
        );
        await ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           VALUES ($1, $2, 2021, 6, 650, '2021-06-30', 'manual')`,
          [id("Second"), userId],
        );
        await ds.query(`UPDATE accounts SET balance = 640 WHERE id = $1`, [id("Second")]);
        const counts = await inTransaction(userId, (m) => revertChanges(handlers, m, userId, undo));
        const undoQueries = queries;
        results.push({ counts, state: await state(userId, seeded), undoQueries });
      }
      const [batched, oneByOne] = results;
      expect(batched?.counts).toEqual(oneByOne?.counts);
      expect(batched?.state).toEqual(oneByOne?.state);
      // The batch undo kept them itself, without falling back to one value at a time.
      expect(must(batched, "batched").undoQueries).toBeLessThan(
        must(oneByOne, "one by one").undoQueries / 2,
      );
      // Kept: Saver's March edit, Empty's January add, Second's June delete (the month is taken).
      // 11 edits and deletes less 2 kept are restored; 5 adds less 1 kept are removed.
      expect(batched?.counts).toEqual({ restored: 9, removed: 4, kept: 3 });
      const values = must(batched, "batched").state.values;
      expect(values.find((v) => v.key === "Saver:2020-03")?.value).toBe("444.00");
      expect(values.find((v) => v.key === "Empty:2023-01")?.value).toBe("11.00");
      expect(values.find((v) => v.key === "Second:2021-06")?.value).toBe("650.00");
    });

    it("refuses at the write the change a one-value write refuses, and saves nothing", async () => {
      const results = [];
      for (const [userId, handlers] of [
        [BATCHED_USER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_USER, ONE_BY_ONE],
      ] as const) {
        const seeded = await seed(userId);
        const staged = await stage(userId, changeSet(seeded));
        const before = await state(userId, seeded);
        // Another request saves Second's January between the commit's check and its write.
        await ds.query(
          `UPDATE account_details SET value = 101, updated_at = now() + interval '1 second'
            WHERE account_id = $1 AND year = 2021 AND month = 1`,
          [must(seeded.accounts.get("Second"), "Second")],
        );
        const error = await caught(
          inTransaction(userId, (m) => applyChanges(racing(handlers), m, userId, staged)),
          ConflictException,
        );
        const after = await state(userId, seeded);
        results.push({ response: error.getResponse(), after, before });
      }
      const [batched, oneByOne] = results;
      expect(batched?.response).toEqual(oneByOne?.response);
      expect(batched?.response).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "second-jan", code: "stale_target" }],
      });
      // Nothing saved: every other value and balance is as it was, the raced January aside.
      const unchanged = (s: NonNullable<typeof batched>["before"]) =>
        s.values.filter((v) => v.key !== "Second:2021-01");
      expect(unchanged(must(batched, "batched").after)).toEqual(
        unchanged(must(batched, "batched").before),
      );
      expect(batched?.after.accounts).toEqual(batched?.before.accounts);
    });

    it("refuses at the write a past month of an account connected to a bank since the check", async () => {
      const results = [];
      for (const [userId, handlers] of [
        [BATCHED_USER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_USER, ONE_BY_ONE],
      ] as const) {
        const seeded = await seed(userId);
        const staged = await stage(userId, changeSet(seeded));
        const [connection] = await ds.query(
          `INSERT INTO bank_connections (user_id, institution_id)
           VALUES ($1, 'test-bank-' || gen_random_uuid()) RETURNING id`,
          [userId],
        );
        // Connected after the check read the account (the racing handlers skip the read).
        const checked = new Set<string>();
        const balance = handlers.balance;
        const connectAfterCheck: ChangeHandlers = {
          ...handlers,
          balance: {
            ...balance,
            async recheck(em, user, change, scope) {
              const refused = await balance.recheck?.(em, user, change, scope);
              checked.add(change.ref);
              // The commit rechecks every balance add and edit (deletes have no recheck).
              const rechecked = staged.filter((c) => c.kind === "balance" && c.action !== "delete");
              if (checked.size === rechecked.length) {
                await em.query(`UPDATE accounts SET connection_id = $1 WHERE id = $2`, [
                  connection.id,
                  must(seeded.accounts.get("Loan"), "Loan"),
                ]);
              }
              return refused ?? null;
            },
          },
        };
        const error = await caught(
          inTransaction(userId, (m) => applyChanges(connectAfterCheck, m, userId, staged)),
          ConflictException,
        );
        results.push(error.getResponse());
      }
      expect(results[0]).toEqual(results[1]);
      // Adds go first: Loan's August add is the first write on a past month of the account.
      expect(results[0]).toMatchObject({
        conflicts: [{ ref: "loan-aug", code: "bank_month_locked" }],
      });
    });
  },
);
