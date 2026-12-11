import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { ConflictException, Logger as NestLogger } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager, Logger } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import { ChangeBatchRefusal, changeRefusalOf } from "../../changes/change-handler";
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
const BATCHED_OWNER = "owner-batched";
const ONE_BY_ONE_OWNER = "owner-one-by-one";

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
    // 600 to 500 and back to 600: the balance ends where it started, but moved twice.
    add("netzero-add-feb", "Netzero add", "2021-02", 500),
    add("netzero-add-mar", "Netzero add", "2021-03", 600),
    remove("netzero-delete-mar", "Netzero delete:2021-03"),
    remove("netzero-delete-feb", "Netzero delete:2021-02"),
  ];
};

/** Every seeded account a balance change of changeSet writes: all of them but Bystander. */
const balanceAccounts = (seeded: Seeded) =>
  [...seeded.accounts.keys()].filter((name) => name !== "Bystander").sort();

/** An undo entry as the balance lock reads it: kind, action, target and snapshot. */
const lockEntry = (
  kind: UndoEntry["kind"],
  action: UndoEntry["action"],
  targetId: string,
  snapshot: JsonValue,
): UndoEntry => ({ ref: `${kind}-${action}`, kind, action, targetId, writtenEtag: null, snapshot });

/**
 * Handlers whose first balance write (batched or one value) runs `act` first, in the commit's
 * transaction: another request's write landing after every check of the commit has passed.
 */
const beforeFirstBalanceWrite = (
  handlers: ChangeHandlers,
  act: (em: EntityManager) => Promise<void>,
): ChangeHandlers => {
  const balance = handlers.balance;
  let done = false;
  const once = async (em: EntityManager) => {
    if (!done) {
      done = true;
      await act(em);
    }
  };
  return {
    ...handlers,
    balance: {
      ...balance,
      async applyAdd(em, userId, fields) {
        await once(em);
        return balance.applyAdd(em, userId, fields);
      },
      async applyEdit(em, userId, id, fields, expected) {
        await once(em);
        return balance.applyEdit(em, userId, id, fields, expected);
      },
      async applyDelete(em, userId, id, expected) {
        await once(em);
        return balance.applyDelete(em, userId, id, expected);
      },
      ...(balance.applyAdds && {
        async applyAdds(em, userId, adds, context) {
          await once(em);
          return must(balance.applyAdds, "applyAdds")(em, userId, adds, context);
        },
      }),
      ...(balance.applyEdits && {
        async applyEdits(em, userId, edits, context) {
          await once(em);
          return must(balance.applyEdits, "applyEdits")(em, userId, edits, context);
        },
      }),
      ...(balance.applyDeletes && {
        async applyDeletes(em, userId, deletes, context) {
          await once(em);
          return must(balance.applyDeletes, "applyDeletes")(em, userId, deletes, context);
        },
      }),
    },
  };
};

/** Connects the account to a bank, in the caller's transaction. */
const connect = async (em: EntityManager, userId: string, accountId: string): Promise<void> => {
  const [connection] = await em.query(
    `INSERT INTO bank_connections (user_id, institution_id)
     VALUES ($1, 'test-bank-' || gen_random_uuid()) RETURNING id`,
    [userId],
  );
  await em.query(`UPDATE accounts SET connection_id = $1 WHERE id = $2`, [
    connection.id,
    accountId,
  ]);
};

/** A statement refused because a row it would lock is locked (55P03, under NOWAIT). */
const LockNotAvailable = z.object({ driverError: z.object({ code: z.literal("55P03") }) });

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
    const warn = vi.spyOn(NestLogger.prototype, "warn");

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
        // Balances a run moves away and back (600, 500, 600), which still moves their versions.
        { name: "Netzero add", type: "Saving", balance: 600, months: [[2021, 1, 600]] },
        {
          name: "Netzero delete",
          type: "Saving",
          balance: 600,
          months: [
            [2021, 1, 600],
            [2021, 2, 500],
            [2021, 3, 600],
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
      const batchedSeed = await seed(BATCHED_OWNER);
      const oneSeed = await seed(ONE_BY_ONE_OWNER);
      const batchedSet = await stage(BATCHED_OWNER, changeSet(batchedSeed));
      const oneSet = await stage(ONE_BY_ONE_OWNER, changeSet(oneSeed));

      const batchedUndo = await inTransaction(BATCHED_OWNER, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_OWNER, batchedSet),
      );
      const batchedCommitQueries = queries;
      const oneUndo = await inTransaction(ONE_BY_ONE_OWNER, (m) =>
        applyChanges(ONE_BY_ONE, m, ONE_BY_ONE_OWNER, oneSet),
      );
      // The batches ran: the 15 balances cost a few queries in all, not about seven each.
      expect(batchedCommitQueries).toBeLessThan(queries / 2);
      const committed = await state(BATCHED_OWNER, batchedSeed);
      expect(committed).toEqual(await state(ONE_BY_ONE_OWNER, oneSeed));
      expect(await undoData(BATCHED_OWNER, batchedSeed, batchedUndo)).toEqual(
        await undoData(ONE_BY_ONE_OWNER, oneSeed, oneUndo),
      );
      // Worked by hand. Saver: the add of February 2021 is its newest month, so its balance follows
      // it (2,100). Second: June and May 2021 are deleted, so April (400) is its newest. Loan:
      // August 2020 is added as -4,200 (a loan is stored negative), its newest month. Retype: the
      // type change re-signs its months negative, and the February edit stores 222 as -222; March
      // (-300) stays its newest. Empty: February 2023 (20) is its newest month.
      // Typed: its March edit (350) is its newest month. Typed delete: January (100) is left.
      // Netzero add: February 2021 (500), then March (600), its newest. Netzero delete: March
      // goes (February's 500 is the newest), then February (January's 600).
      expect(committed.accounts.map((a) => [a.name, a.balance])).toEqual([
        ["Empty", "20.00"],
        ["Loan", "-4200.00"],
        ["Netzero add", "600.00"],
        ["Netzero delete", "600.00"],
        ["Retype", "-300.00"],
        ["Saver", "2100.00"],
        ["Second", "400.00"],
        ["Typed", "350.00"],
        ["Typed delete", "100.00"],
      ]);
      // Back at 600, but each moved twice on the way, so its version moved (as one at a time).
      expect(
        committed.accounts.filter((a) => a.name.startsWith("Netzero")).map((a) => a.moved),
      ).toEqual([true, true]);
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

      const batchedRevert = await inTransaction(BATCHED_OWNER, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_OWNER, batchedUndo),
      );
      const batchedRevertQueries = queries;
      const oneRevert = await inTransaction(ONE_BY_ONE_OWNER, (m) =>
        revertChanges(ONE_BY_ONE, m, ONE_BY_ONE_OWNER, oneUndo),
      );
      // The batch undo ran, and did not fall back to one value at a time.
      expect(batchedRevertQueries).toBeLessThan(queries / 2);
      expect(batchedRevert).toEqual(oneRevert);
      // Every change goes back: 7 adds removed, 13 edits and deletes restored (with the type).
      expect(batchedRevert).toEqual({ restored: 13, removed: 7, kept: 0 });
      const reverted = await state(BATCHED_OWNER, batchedSeed);
      expect(reverted).toEqual(await state(ONE_BY_ONE_OWNER, oneSeed));
      // Each balance is back where it was, Saver's, Typed's and Typed delete's at the balance
      // saved since their newest month (900, 777, 888), not the month put back (1,200, 300, 200).
      expect(reverted.accounts.map((a) => [a.name, a.balance])).toEqual([
        ["Empty", "75.00"],
        ["Loan", "-5000.00"],
        ["Netzero add", "600.00"],
        ["Netzero delete", "600.00"],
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
        [BATCHED_OWNER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_OWNER, ONE_BY_ONE],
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
      // 13 edits and deletes less 2 kept are restored; 7 adds less 1 kept are removed.
      expect(batched?.counts).toEqual({ restored: 11, removed: 6, kept: 3 });
      const values = must(batched, "batched").state.values;
      expect(values.find((v) => v.key === "Saver:2020-03")?.value).toBe("444.00");
      expect(values.find((v) => v.key === "Empty:2023-01")?.value).toBe("11.00");
      expect(values.find((v) => v.key === "Second:2021-06")?.value).toBe("650.00");
    });

    it("refuses at the write the change a one-value write refuses, and saves nothing", async () => {
      const results = [];
      for (const [userId, handlers] of [
        [BATCHED_OWNER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_OWNER, ONE_BY_ONE],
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
        [BATCHED_OWNER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_OWNER, ONE_BY_ONE],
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

    /**
     * Commits the change set for both users, with `act` run in the commit's transaction just
     * before its first balance write, and returns each user's refusal.
     */
    const raceAtFirstWrite = async (
      act: (em: EntityManager, userId: string, seeded: Seeded) => Promise<void>,
    ) => {
      const responses = [];
      for (const [userId, handlers] of [
        [BATCHED_OWNER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_OWNER, ONE_BY_ONE],
      ] as const) {
        const seeded = await seed(userId);
        const staged = await stage(userId, changeSet(seeded));
        const before = await state(userId, seeded);
        const raced = beforeFirstBalanceWrite(handlers, (em) => act(em, userId, seeded));
        const error = await caught(
          inTransaction(userId, (m) => applyChanges(raced, m, userId, staged)),
          ConflictException,
        );
        // Nothing saved, the raced write with it (it ran in the commit's transaction).
        expect(await state(userId, seeded)).toEqual(before);
        responses.push(error.getResponse());
      }
      expect(responses[0]).toEqual(responses[1]);
      return responses[0];
    };

    it("refuses at the write an edit of a past month of an account connected since the checks", async () => {
      // Second has edits and deletes but no add: its January edit is its first write.
      const response = await raceAtFirstWrite((em, userId, seeded) =>
        connect(em, userId, must(seeded.accounts.get("Second"), "Second")),
      );
      expect(response).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "second-jan", code: "bank_month_locked" }],
      });
    });

    it("refuses at the write a delete of a value of an account connected since the checks", async () => {
      // Typed delete has one delete and nothing else.
      const response = await raceAtFirstWrite((em, userId, seeded) =>
        connect(em, userId, must(seeded.accounts.get("Typed delete"), "Typed delete")),
      );
      expect(response).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "typed-delete-feb", code: "bank_connected" }],
      });
    });

    it("refuses at the write an add for a month recorded since the checks, never replacing it", async () => {
      // A check-in records Saver's February 2021 after the commit's checks found it free.
      const response = await raceAtFirstWrite(async (em, userId, seeded) => {
        await em.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           VALUES ($1, $2, 2021, 2, 2050, '2021-02-28', 'manual')`,
          [must(seeded.accounts.get("Saver"), "Saver"), userId],
        );
      });
      expect(response).toMatchObject({
        code: "import_conflict",
        conflicts: [{ ref: "saver-feb-21", code: "month_recorded" }],
      });
    });

    it("reads the bank month rule on the commit's clock, the one its writes use", async () => {
      const seeded = await seed(BATCHED_OWNER);
      const saver = must(seeded.accounts.get("Saver"), "Saver");
      const march = must(seeded.values.get("Saver:2020-03"), "Saver:2020-03");
      await inTransaction(BATCHED_OWNER, async (m) => {
        await connect(m, BATCHED_OWNER, saver);
        // A commit whose clock reads March 2020: March is the connected account's current month,
        // so the rule lets the add and the edit of it through, whatever the machine's clock says.
        const context = { now: new Date("2020-03-15T12:00:00.000Z") };
        await m.query(`DELETE FROM account_details WHERE id = $1`, [march.id]);
        const added = await must(balanceHandler.applyAdds, "applyAdds")(
          m,
          BATCHED_OWNER,
          [{ fields: { accountId: saver, month: "2020-03", value: 321 } }],
          context,
        );
        expect(added).toHaveLength(1);
        const [row] = await m.query(
          `SELECT id, updated_at AS "updatedAt" FROM account_details
                                       WHERE account_id = $1 AND year = 2020 AND month = 3`,
          [saver],
        );
        const edited = await must(balanceHandler.applyEdits, "applyEdits")(
          m,
          BATCHED_OWNER,
          [{ id: String(row.id), fields: { value: 322 }, expected: row.updatedAt }],
          context,
        );
        expect(edited).toHaveLength(1);
        // February 2020 is a past month on that clock: refused.
        const error = await caught(
          must(balanceHandler.applyEdits, "applyEdits")(
            m,
            BATCHED_OWNER,
            [
              {
                id: String(must(seeded.values.get("Saver:2020-02"), "Feb").id),
                fields: { value: 1 },
                expected: must(seeded.values.get("Saver:2020-02"), "Feb").updatedAt,
              },
            ],
            context,
          ),
          ChangeBatchRefusal,
        );
        expect(changeRefusalOf(error.refusal)).toBe("bank_month_locked");
      });
    });

    it("locks every account the balance writes touch before the first of them", async () => {
      const seeded = await seed(BATCHED_OWNER);
      const staged = await stage(BATCHED_OWNER, changeSet(seeded));
      // From another connection, without waiting: which accounts the commit holds by then.
      const held: Array<string> = [];
      const probe = beforeFirstBalanceWrite(CHANGE_HANDLERS_FOR_TESTS, async () => {
        for (const [name, id] of seeded.accounts) {
          try {
            await ds.query(`SELECT id FROM accounts WHERE id = $1 FOR UPDATE NOWAIT`, [id]);
          } catch (error_) {
            if (LockNotAvailable.safeParse(error_).success) {
              held.push(name);
            }
          }
        }
      });
      await inTransaction(BATCHED_OWNER, (m) => applyChanges(probe, m, BATCHED_OWNER, staged));
      // Every account is locked before the first balance batch (the adds) runs, those only
      // the edit and delete batches write (Second, Typed, Typed delete, Netzero delete) too.
      expect(held.sort()).toEqual([...seeded.accounts.keys()].sort());
    });

    /**
     * The names of the accounts another connection cannot lock now, without waiting, to update
     * them (as the bank sync and a balance save do). A row only referenced by a new row (a goal
     * add's account, under the foreign key's KEY SHARE lock) can still be updated, so is free.
     */
    const heldAccounts = async (accounts: Map<string, string>): Promise<Array<string>> => {
      const held: Array<string> = [];
      for (const [name, id] of accounts) {
        try {
          await ds.query(`SELECT id FROM accounts WHERE id = $1 FOR NO KEY UPDATE NOWAIT`, [id]);
        } catch (error_) {
          if (LockNotAvailable.safeParse(error_).success) {
            held.push(name);
          }
        }
      }
      return held.sort();
    };

    /**
     * The change set with three work log adds staged after it, and an account no change names
     * ("Bystander", added to `seeded.accounts`).
     */
    const mixedSet = async (userId: string, seeded: Seeded): Promise<Array<StagedRow>> => {
      const [bystander] = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, 'Bystander', 'Saving', 10, 'GBP') RETURNING id`,
        [userId],
      );
      seeded.accounts.set("Bystander", bystander.id);
      return [
        ...changeSet(seeded),
        ...[0, 1, 2].map((i): StagedRow => ({
          ref: `work-${i}`,
          kind: "work_log",
          action: "add",
          fields: { date: "2026-01-05", description: `Work ${i}`, hoursWorked: 1, hourlyRate: 50 },
        })),
      ];
    };

    /**
     * mixedSet with a second account edit, of an account no balance change writes (Bystander),
     * staged after Retype's.
     */
    const withBystanderEdit = async (seeded: Seeded): Promise<Array<StagedRow>> => {
      const rows = await mixedSet(BATCHED_OWNER, seeded);
      const bystander = must(seeded.accounts.get("Bystander"), "Bystander");
      const [version]: Array<{ updatedAt: Date }> = await ds.query(
        `SELECT updated_at AS "updatedAt" FROM accounts WHERE id = $1`,
        [bystander],
      );
      rows.push({
        ref: "bystander-rate",
        kind: "account",
        action: "edit",
        targetId: bystander,
        version: etagFor(must(version, "version").updatedAt),
        fields: { interestRate: 2 },
      });
      return rows;
    };

    /**
     * Commits `staged` with probes: the accounts held at each account edit, while the work logs
     * save, and at the first balance batch.
     */
    const commitProbed = async (seeded: Seeded, staged: Array<StagedChange>) => {
      const { work_log: workLog, account } = CHANGE_HANDLERS_FOR_TESTS;
      const atAccountEdits: Array<Array<string>> = [];
      const whileWorkLogs: Array<Array<string>> = [];
      const atFirstBalance: Array<Array<string>> = [];
      const probed = beforeFirstBalanceWrite(
        {
          ...CHANGE_HANDLERS_FOR_TESTS,
          account: {
            ...account,
            async applyEdit(em, userId, id, fields, expected) {
              atAccountEdits.push(await heldAccounts(seeded.accounts));
              return account.applyEdit(em, userId, id, fields, expected);
            },
          },
          work_log: {
            ...workLog,
            async applyAdds(em, userId, adds, context) {
              whileWorkLogs.push(await heldAccounts(seeded.accounts));
              return must(workLog.applyAdds, "applyAdds")(em, userId, adds, context);
            },
          },
        },
        async () => {
          atFirstBalance.push(await heldAccounts(seeded.accounts));
        },
      );
      await inTransaction(BATCHED_OWNER, (m) => applyChanges(probed, m, BATCHED_OWNER, staged));
      return { atAccountEdits, whileWorkLogs, atFirstBalance };
    };

    it("locks the balances' accounts from their first batch only, never while other kinds write", async () => {
      const seeded = await seed(BATCHED_OWNER);
      // No account change: the balances, staged first, still save last (orderForCommit).
      const rows = (await mixedSet(BATCHED_OWNER, seeded)).filter((row) => row.kind !== "account");
      const staged = await stage(BATCHED_OWNER, rows);
      const probes = await commitProbed(seeded, staged);
      expect(probes.atAccountEdits).toEqual([]);
      // No account is locked while the work logs save.
      expect(probes.whileWorkLogs).toEqual([[]]);
      // From the first balance batch: every account a balance change writes, and no other.
      expect(probes.atFirstBalance).toEqual([balanceAccounts(seeded)]);
    });

    it("locks every account the set writes before its first account edit, all at once", async () => {
      const seeded = await seed(BATCHED_OWNER);
      const staged = await stage(BATCHED_OWNER, await withBystanderEdit(seeded));
      const probes = await commitProbed(seeded, staged);
      // At the first account edit (Retype's, order -1, the first run of the commit), before it
      // writes: every account the commit writes, Bystander's (the second edit's) and the
      // balances' with it, taken in one statement in id order. So neither the second edit nor a
      // balance batch locks a lower id after a higher one.
      const every = [...balanceAccounts(seeded), "Bystander"].sort();
      expect(probes.atAccountEdits).toEqual([every, every]);
      expect(probes.whileWorkLogs).toEqual([every]);
      expect(probes.atFirstBalance).toEqual([every]);
    });

    it("commits and undoes work log adds as one entry at a time does, keeping each changed since", async () => {
      const {
        applyAdds: _adds,
        revertBatch: _revert,
        revertsInBatch: _reverts,
        settleUndos: _settle,
        ...oneByOneWorkLog
      } = CHANGE_HANDLERS_FOR_TESTS.work_log;
      const results = [];
      for (const [userId, handlers] of [
        [BATCHED_OWNER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_OWNER, { ...CHANGE_HANDLERS_FOR_TESTS, work_log: oneByOneWorkLog }],
      ] as const) {
        const invoice = async (status: string) => {
          const [row]: Array<{ id: string }> = await ds.query(
            `INSERT INTO invoices (user_id, invoice_number, client_name, issue_date, due_date, status)
             VALUES ($1, 'INV-' || $2, 'Client', '2026-01-31', '2026-03-02', $2) RETURNING id`,
            [userId, status],
          );
          return must(row, "invoice").id;
        };
        const [draft, voided] = [await invoice("draft"), await invoice("void")];
        // Text the write trims, an empty note it stores as none, an amount from hours and rate.
        const rows = Array.from({ length: 6 }, (_, i): StagedRow => ({
          ref: `w${i}`,
          kind: "work_log",
          action: "add",
          fields: {
            date: `2026-01-0${i + 1}`,
            description: `  Work ${i}  `,
            hoursWorked: 1.25 + i,
            hourlyRate: 47.5,
            clientName: i % 2 === 0 ? "  Acme  " : null,
            notes: "",
          },
        }));
        const staged = await stage(userId, rows);
        const undo = await inTransaction(userId, (m) => applyChanges(handlers, m, userId, staged));
        const commitQueries = queries;
        const entries = async () => {
          const found: Array<{
            date: string;
            description: string;
            hours: string;
            rate: string;
            amount: string;
            client: string | null;
            source: string;
            notes: string | null;
            invoiced: boolean;
          }> = await ds.query(
            `SELECT to_char(date, 'YYYY-MM-DD') AS date, description, hours_worked::text AS hours,
                    hourly_rate::text AS rate, amount::text AS amount, client_name AS client,
                    income_source AS source, notes, invoice_id IS NOT NULL AS invoiced
               FROM work_log_entries WHERE user_id = $1 ORDER BY date`,
            [userId],
          );
          return found;
        };
        const committed = await entries();
        const ids: Array<{ id: string; date: string }> = await ds.query(
          `SELECT id, to_char(date, 'YYYY-MM-DD') AS date FROM work_log_entries WHERE user_id = $1`,
          [userId],
        );
        const idOn = (day: number) =>
          must(
            ids.find((r) => r.date === `2026-01-0${day}`),
            "id",
          ).id;
        // Undo data: each add names its entry at the version the commit left it.
        const versions: Array<{ id: string; updatedAt: Date }> = await ds.query(
          `SELECT id, updated_at AS "updatedAt" FROM work_log_entries WHERE user_id = $1`,
          [userId],
        );
        const current = new Map(versions.map((v) => [v.id, etagFor(v.updatedAt)]));
        const undoShape = undo.map((e) => ({
          ref: e.ref,
          action: e.action,
          snapshot: e.snapshot,
          written: e.writtenEtag === current.get(e.targetId),
        }));
        // Since the commit: entry 2 saved again, entry 3 deleted, entry 4 put on a draft invoice
        // (locked: kept), entry 5 on a void one (still removable). Entries 1 and 6 untouched.
        await ds.query(
          `UPDATE work_log_entries SET notes = 'later', updated_at = now() + interval '1 second'
            WHERE id = $1`,
          [idOn(2)],
        );
        await ds.query(`DELETE FROM work_log_entries WHERE id = $1`, [idOn(3)]);
        await ds.query(`UPDATE work_log_entries SET invoice_id = $2 WHERE id = $1`, [
          idOn(4),
          draft,
        ]);
        await ds.query(`UPDATE work_log_entries SET invoice_id = $2 WHERE id = $1`, [
          idOn(5),
          voided,
        ]);
        warn.mockClear();
        const counts = await inTransaction(userId, (m) => revertChanges(handlers, m, userId, undo));
        results.push({
          committed,
          undoShape,
          counts,
          left: await entries(),
          commitQueries,
          undoQueries: queries,
          warnings: warn.mock.calls.length,
        });
      }
      const [batched, oneByOne] = results;
      expect(batched?.committed).toEqual(oneByOne?.committed);
      expect(batched?.undoShape).toEqual(oneByOne?.undoShape);
      expect(batched?.counts).toEqual(oneByOne?.counts);
      expect(batched?.left).toEqual(oneByOne?.left);
      // Worked by hand: 1.25 h at 47.50 = 59.375, stored 59.38; the text trimmed, no note.
      expect(must(batched, "batched").committed[0]).toEqual({
        date: "2026-01-01",
        description: "Work 0",
        hours: "1.25",
        rate: "47.50",
        amount: "59.38",
        client: "Acme",
        source: "self-employed",
        notes: null,
        invoiced: false,
      });
      expect(batched?.undoShape.every((e) => e.written)).toBe(true);
      // Removed: 1, 5 and 6; kept: 2 (saved since), 3 (deleted since), 4 (on a draft invoice).
      expect(batched?.counts).toEqual({ restored: 0, removed: 3, kept: 3 });
      expect(batched?.left.map((e: { date: string }) => e.date)).toEqual([
        "2026-01-02",
        "2026-01-04",
      ]);
      // The batch did it, in a few statements, without falling back to one entry at a time.
      expect(batched?.warnings).toBe(0);
      expect(must(batched, "batched").commitQueries).toBeLessThan(
        must(oneByOne, "one by one").commitQueries,
      );
      expect(must(batched, "batched").undoQueries).toBeLessThan(
        must(oneByOne, "one by one").undoQueries / 2,
      );
    });

    it("settles account and work log undo entries in one read as one entry at a time does", async () => {
      const seeded = await seed(BATCHED_OWNER);
      const id = (name: string) => must(seeded.accounts.get(name), name);
      const [inserted]: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO work_log_entries (user_id, date, description, hours_worked, hourly_rate, amount)
         VALUES ($1, '2026-01-05', 'Work', 1, 50, 50) RETURNING id, updated_at AS "updatedAt"`,
        [BATCHED_OWNER],
      );
      const work = must(inserted, "work log entry");
      const stale = etagFor(new Date("2020-01-01T00:00:00.000Z"));
      const missing = "00000000-0000-4000-8000-000000000000";
      const undoEntry = (
        kind: UndoEntry["kind"],
        action: UndoEntry["action"],
        targetId: string,
      ): UndoEntry => ({
        ref: `${kind}-${action}-${targetId}`,
        kind,
        action,
        targetId,
        writtenEtag: stale,
        snapshot: null,
      });
      const cases: Array<["account" | "work_log", Array<UndoEntry>, Array<boolean>]> = [
        // An edit moved since takes the version now (Saver, named in upper case too); an add,
        // a delete and a missing record keep theirs.
        [
          "account",
          [
            undoEntry("account", "edit", id("Saver")),
            undoEntry("account", "edit", id("Second").toUpperCase()),
            undoEntry("account", "add", id("Loan")),
            undoEntry("account", "delete", id("Typed")),
            undoEntry("account", "edit", missing),
          ],
          [true, true, false, false, false],
        ],
        // An add or edit moved since takes the version now; a delete and a missing entry keep theirs.
        [
          "work_log",
          [
            undoEntry("work_log", "add", work.id),
            undoEntry("work_log", "edit", work.id.toUpperCase()),
            undoEntry("work_log", "delete", work.id),
            undoEntry("work_log", "add", missing),
          ],
          [true, true, false, false],
        ],
      ];
      await inTransaction(BATCHED_OWNER, async (m) => {
        for (const [kind, entries, expectedMoves] of cases) {
          const handler = must(CHANGE_HANDLERS_FOR_TESTS[kind], kind);
          const batched = await must(handler.settleUndos, "settleUndos")(m, BATCHED_OWNER, entries);
          const oneByOne = [];
          for (const entry of entries) {
            oneByOne.push(await must(handler.settleUndo, "settleUndo")(m, BATCHED_OWNER, entry));
          }
          expect(batched).toEqual(oneByOne);
          const moved = batched.map((entry) => entry.writtenEtag !== stale);
          expect(moved).toEqual(expectedMoves);
        }
      });
      expect(etagFor(work.updatedAt)).not.toBe(stale);
    });

    it("locks, for a commit's changes or an undo's entries, only the accounts balance writes touch", async () => {
      const seeded = await seed(BATCHED_OWNER);
      await mixedSet(BATCHED_OWNER, seeded);
      const bystander = must(seeded.accounts.get("Bystander"), "Bystander");
      const staged = await stage(BATCHED_OWNER, changeSet(seeded));
      const pick = (ref: string) =>
        must(
          staged.find((change) => change.ref === ref),
          ref,
        );
      const id = (name: string) => must(seeded.accounts.get(name), name);
      const value = (key: string) => String(must(seeded.values.get(key), key).id);
      const lockAndProbe = (
        records: { changes: Array<StagedChange> } | { entries: Array<UndoEntry> },
      ) =>
        inTransaction(BATCHED_OWNER, async (m) => {
          const ids = await must(balanceHandler.lockedAccounts, "lockedAccounts")(
            m,
            BATCHED_OWNER,
            records,
          );
          await m.query(
            `SELECT id FROM accounts WHERE user_id = $1 AND id = ANY($2::uuid[]) FOR UPDATE`,
            [BATCHED_OWNER, ids],
          );
          return heldAccounts(seeded.accounts);
        });
      // A commit: an add's account (Empty), an edit's target's account (Second, from its prior),
      // and not a goal add's account, which names an account the same way (Bystander).
      const changes: Array<StagedChange> = [
        pick("empty-jan"),
        pick("second-jan"),
        {
          ref: "goal",
          kind: "savings_goal",
          action: "add",
          fields: { accountId: bystander, targetAmount: 1, targetDate: "2031-06-30" },
        },
      ];
      expect(await lockAndProbe({ changes })).toEqual(["Empty", "Second"]);
      // An undo: an add's value's account, read by the value's id (Netzero add); a delete's and an
      // edit's snapshot account, in any case (Typed delete, Typed). Not an add whose id is not a
      // value's, a snapshot that does not parse, nor any entry of another kind, even one whose
      // target id or snapshot reads like a balance's (Saver, Bystander).
      const entries: Array<UndoEntry> = [
        lockEntry("balance", "add", value("Netzero add:2021-01"), null),
        lockEntry("balance", "add", "not-a-value", null),
        lockEntry("balance", "delete", "1", { accountId: id("Typed delete").toUpperCase() }),
        lockEntry("balance", "edit", value("Typed:2020-01"), { accountId: id("Typed") }),
        lockEntry("balance", "edit", value("Loan:2020-01"), { accountId: "not-an-account" }),
        lockEntry("savings_goal", "add", value("Saver:2020-01"), null),
        lockEntry("savings_goal", "edit", "goal", { accountId: bystander }),
      ];
      expect(await lockAndProbe({ entries })).toEqual(["Netzero add", "Typed", "Typed delete"]);
    });

    it("locks at undo every account the balance and account entries write before the first, and none before", async () => {
      const seeded = await seed(BATCHED_OWNER);
      const staged = await stage(BATCHED_OWNER, await withBystanderEdit(seeded));
      const undo = await inTransaction(BATCHED_OWNER, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_OWNER, staged),
      );
      const { work_log: workLog, balance } = CHANGE_HANDLERS_FOR_TESTS;
      const whileWorkLogs: Array<Array<string>> = [];
      const atBalances: Array<Array<string>> = [];
      const probed: ChangeHandlers = {
        ...CHANGE_HANDLERS_FOR_TESTS,
        work_log: {
          ...workLog,
          async revertBatch(em, userId, entries) {
            whileWorkLogs.push(await heldAccounts(seeded.accounts));
            return must(workLog.revertBatch, "revertBatch")(em, userId, entries);
          },
        },
        balance: {
          ...balance,
          async revertBatch(em, userId, entries) {
            atBalances.push(await heldAccounts(seeded.accounts));
            return must(balance.revertBatch, "revertBatch")(em, userId, entries);
          },
        },
      };
      const counts = await inTransaction(BATCHED_OWNER, (m) =>
        revertChanges(probed, m, BATCHED_OWNER, undo),
      );
      // 6 balance edits, 6 balance deletes and the two account edits restored; 7 balance adds
      // and 3 work log adds removed.
      expect(counts).toEqual({ restored: 14, removed: 10, kept: 0 });
      // The work log adds undo first, with nothing locked (the account edits undo last).
      expect(whileWorkLogs).toEqual([[]]);
      // The balances undo in one batch, every account the undo writes locked before it: Empty and
      // Netzero add only through their adds' values (read by id), Second, Typed, Typed delete and
      // Netzero delete only through their edit and delete snapshots, and Bystander, which only
      // the account edit undone after the balances writes.
      expect(atBalances).toEqual([[...balanceAccounts(seeded), "Bystander"].sort()]);
    });

    it("locks, before an undo turns an account back from a property, a mortgage linked to it since", async () => {
      const accounts = new Map<string, string>();
      for (const [name, type, balance] of [
        ["Home", "Saving", 10],
        ["Mortgage", "Mortgage", -1000],
      ] as const) {
        const [row] = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, $2, $3, $4, 'GBP') RETURNING id`,
          [BATCHED_OWNER, name, type, balance],
        );
        accounts.set(name, row.id);
      }
      const home = must(accounts.get("Home"), "Home");
      const mortgage = must(accounts.get("Mortgage"), "Mortgage");
      // The agent may make an account a property (only a property's or mortgage's own type is
      // kept), and the user links a mortgage to it after the commit.
      const [version]: Array<{ updatedAt: Date }> = await ds.query(
        `SELECT updated_at AS "updatedAt" FROM accounts WHERE id = $1`,
        [home],
      );
      const staged = await stage(BATCHED_OWNER, [
        {
          ref: "to-property",
          kind: "account",
          action: "edit",
          targetId: home,
          version: etagFor(must(version, "version").updatedAt),
          fields: { type: "Property" },
        },
      ]);
      const undo = await inTransaction(BATCHED_OWNER, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_OWNER, staged),
      );
      await ds.query(`UPDATE accounts SET linked_account_id = $1 WHERE id = $2`, [home, mortgage]);
      const { account } = CHANGE_HANDLERS_FOR_TESTS;
      const atUndo: Array<Array<string>> = [];
      const probed: ChangeHandlers = {
        ...CHANGE_HANDLERS_FOR_TESTS,
        account: {
          ...account,
          async undoEdit(em, userId, id, raw, expected) {
            atUndo.push(await heldAccounts(accounts));
            return account.undoEdit(em, userId, id, raw, expected);
          },
        },
      };
      const counts = await inTransaction(BATCHED_OWNER, (m) =>
        revertChanges(probed, m, BATCHED_OWNER, undo),
      );
      expect(counts).toEqual({ restored: 1, removed: 0, kept: 0 });
      // Before the undo writes: the mortgage its type change unlinks, with the account, in the
      // one id-ordered lock, not later out of order inside the write.
      expect(atUndo).toEqual([["Home", "Mortgage"]]);
      const after: Array<{ name: string; type: string; linked: string | null }> = await ds.query(
        `SELECT name, type, linked_account_id AS linked FROM accounts
          WHERE user_id = $1 ORDER BY name`,
        [BATCHED_OWNER],
      );
      expect(after).toEqual([
        { name: "Home", type: "Saving", linked: null },
        { name: "Mortgage", type: "Mortgage", linked: null },
      ]);
    });

    it("reports the account move of the first delete that moves a balance, as one value at a time", async () => {
      const results = [];
      for (const [userId, batched] of [
        [BATCHED_OWNER, true],
        [ONE_BY_ONE_OWNER, false],
      ] as const) {
        const seeded = await seed(userId);
        const value = (key: string) => must(seeded.values.get(key), key);
        // March (600) then February (500): the balance goes 600, 500, 600.
        const deletes = [value("Netzero delete:2021-03"), value("Netzero delete:2021-02")].map(
          (row) => ({ id: String(row.id), expected: row.updatedAt }),
        );
        const moved = await inTransaction(userId, async (m) => {
          if (batched) {
            const deleted = await must(balanceHandler.applyDeletes, "applyDeletes")(
              m,
              userId,
              deletes,
              { now: new Date() },
            );
            return deleted.map((one) => one.moved ?? []);
          }
          const out = [];
          for (const one of deletes) {
            out.push(
              (await balanceHandler.applyDelete(m, userId, one.id, one.expected)).moved ?? [],
            );
          }
          return out;
        });
        const accountId = must(seeded.accounts.get("Netzero delete"), "Netzero delete");
        const [after]: Array<{ updatedAt: Date }> = await ds.query(
          `SELECT updated_at AS "updatedAt" FROM accounts WHERE id = $1`,
          [accountId],
        );
        const seededVersion = must(seeded.accountVersions.get("Netzero delete"), "version");
        results.push(
          moved.map((records) =>
            records.map((record) => ({
              kind: record.kind,
              account: record.id === accountId,
              fromSeed: record.from.getTime() === seededVersion.getTime(),
              toAfter: record.to.getTime() === must(after, "after").updatedAt.getTime(),
            })),
          ),
        );
      }
      expect(results[0]).toEqual(results[1]);
      // The first delete moved the account from its seeded version to the commit's; the second
      // moved the balance back, from the version the first left, which is no move to report.
      expect(results[0]).toEqual([
        [{ kind: "account", account: true, fromSeed: true, toAfter: true }],
        [],
      ]);
    });

    /** The warnings the undo logged for a batch it undid one entry at a time instead. */
    const fallbacks = () =>
      warn.mock.calls.map(([message]) => String(message)).filter((m) => m.includes("batch undo"));

    /**
     * Commits the change set for both users, runs `since` (what happened between the commit and
     * the undo), then undoes it. Returns each user's
     * counts and state, and the batch undo's fallback warnings.
     */
    const undoBoth = async (
      since: (userId: string, seeded: Seeded, undo: Array<UndoEntry>) => Promise<void>,
    ) => {
      const results = [];
      for (const [userId, handlers] of [
        [BATCHED_OWNER, CHANGE_HANDLERS_FOR_TESTS],
        [ONE_BY_ONE_OWNER, ONE_BY_ONE],
      ] as const) {
        const seeded = await seed(userId);
        const staged = await stage(userId, changeSet(seeded));
        const undo = await inTransaction(userId, (m) => applyChanges(handlers, m, userId, staged));
        await since(userId, seeded, undo);
        warn.mockClear();
        const counts = await inTransaction(userId, (m) => revertChanges(handlers, m, userId, undo));
        results.push({ counts, state: await state(userId, seeded), fallbacks: fallbacks() });
      }
      const [batched, oneByOne] = results;
      expect(batched?.counts).toEqual(oneByOne?.counts);
      expect(batched?.state).toEqual(oneByOne?.state);
      return { batched: must(batched, "batched"), oneByOne: must(oneByOne, "one by one") };
    };

    it("undoes one entry at a time, with a warning, when a statement of the batch writes fewer values than read", async () => {
      // A trigger keeps Saver's added February 2021 (2,100) from being deleted, as a value saved
      // again between the batch's read and its delete would: the batch's delete removes one value
      // fewer than it read, and only the one-value undo can decide that value.
      const { batched } = await undoBoth(async () => {
        await ds.query(
          `CREATE OR REPLACE FUNCTION keep_saver_feb() RETURNS trigger LANGUAGE plpgsql AS $$
           BEGIN
             IF OLD.year = 2021 AND OLD.month = 2 AND OLD.value = 2100 THEN
               RETURN NULL;
             END IF;
             RETURN OLD;
           END $$`,
        );
        await ds.query(
          `CREATE OR REPLACE TRIGGER keep_saver_feb BEFORE DELETE ON account_details
             FOR EACH ROW EXECUTE FUNCTION keep_saver_feb()`,
        );
      });
      // The batch rolled back, and one at a time undid every entry, with the counts and state of
      // one value at a time: 7 adds removed, 13 edits and deletes restored. (The one-value undo
      // claims the value, then deletes it, so it counts the add removed though the trigger kept
      // the row; without a trigger nothing can stop a delete of a claimed row.)
      expect(batched.counts).toEqual({ restored: 13, removed: 7, kept: 0 });
      // The warning names the error's class only, never a value.
      expect(batched.fallbacks).toEqual([
        "A batch undo of 19 balance entries fell back to one at a time (ChangeBatchFallback)",
      ]);
      expect(batched.state.values.find((v) => v.key === "Saver:2021-02")?.value).toBe("2100.00");
    });

    it("fails the undo on an error that is not one the one-entry undo decides", async () => {
      const seeded = await seed(BATCHED_OWNER);
      const staged = await stage(BATCHED_OWNER, changeSet(seeded));
      const undo = await inTransaction(BATCHED_OWNER, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, BATCHED_OWNER, staged),
      );
      const faulty: ChangeHandlers = {
        ...CHANGE_HANDLERS_FOR_TESTS,
        balance: {
          ...balanceHandler,
          async revertBatch() {
            throw new TypeError("a fault in the batch code");
          },
        },
      };
      warn.mockClear();
      const error = await caught(
        inTransaction(BATCHED_OWNER, (m) => revertChanges(faulty, m, BATCHED_OWNER, undo)),
        TypeError,
      );
      expect(error.message).toBe("a fault in the batch code");
      expect(fallbacks()).toEqual([]);
      // The undo rolled back whole: every committed value is still there.
      const committed = await state(BATCHED_OWNER, seeded);
      expect(committed.accounts.find((a) => a.name === "Saver")?.balance).toBe("2100.00");
    });

    it("keeps, on undo, each value whose sign the account's type now refuses", async () => {
      const { batched } = await undoBoth(async (_userId, seeded) => {
        // Second becomes a loan since the commit: its months and balance are stored negative,
        // with their versions unchanged.
        const id = must(seeded.accounts.get("Second"), "Second");
        await ds.transaction(async (m) => {
          await m.query(`UPDATE accounts SET type = 'Loan', balance = -balance WHERE id = $1`, [
            id,
          ]);
          await m.query(`UPDATE account_details SET value = -value WHERE account_id = $1`, [id]);
        });
      });
      // Second's January edit (100) and its June and May deletes (600, 500) would go back
      // positive on a loan: kept. The other 10 edits and deletes are restored, the 7 adds removed.
      expect(batched.counts).toEqual({ restored: 10, removed: 7, kept: 3 });
      expect(batched.fallbacks).toEqual([]);
      const second = batched.state.values.filter((v) => v.key.startsWith("Second:"));
      // January to April as the commit left them, negated: -10 (the edit), -200, -300, -400.
      expect(second.map((v) => [v.key, v.value])).toEqual([
        ["Second:2021-01", "-10.00"],
        ["Second:2021-02", "-200.00"],
        ["Second:2021-03", "-300.00"],
        ["Second:2021-04", "-400.00"],
      ]);
    });

    it("keeps, on undo, a deleted value whose id another user's value has taken", async () => {
      const { batched } = await undoBoth(async (userId, _seeded, undo) => {
        // Another user's value holds the id of Second's deleted June by undo time.
        const june = must(
          undo.find((entry) => entry.ref === "second-jun"),
          "second-jun",
        );
        const [other] = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, 'Other', 'Saving', 1, 'GBP') RETURNING id`,
          [`other-of-${userId}`],
        );
        await ds.query(
          `INSERT INTO account_details (id, account_id, user_id, year, month, value, as_of_date, source)
           VALUES ($1, $2, $3, 2021, 6, 1, '2021-06-30', 'manual')`,
          [Number(june.targetId), other.id, `other-of-${userId}`],
        );
      });
      // Second's June is kept; everything else goes back.
      expect(batched.counts).toEqual({ restored: 12, removed: 7, kept: 1 });
      // The batch saw the id taken itself, without a failed insert to fall back from.
      expect(batched.fallbacks).toEqual([]);
      expect(batched.state.values.some((v) => v.key === "Second:2021-06")).toBe(false);
    });

    it("undoes an add kept before the balance after it was recorded, as one value at a time", async () => {
      const { batched } = await undoBoth(async (_userId, _seeded, undo) => {
        // The entries as an undo from before balanceAfter was kept holds them.
        for (const entry of undo) {
          const snapshot = entry.snapshot;
          if (
            entry.action === "add" &&
            snapshot !== null &&
            typeof snapshot === "object" &&
            !Array.isArray(snapshot)
          ) {
            entry.snapshot = Object.fromEntries(
              Object.entries(snapshot).filter(([key]) => key !== "balanceAfter"),
            );
          }
        }
      });
      expect(batched.counts).toEqual({ restored: 13, removed: 7, kept: 0 });
      expect(batched.fallbacks).toEqual([]);
      // Empty's two adds go, leaving no month: its balance still holds January's 10, the value
      // the last add removed, so it goes back to the 75 kept before the add. Saver keeps months,
      // so its balance follows the newest (December's 1,200 put back), not the 900 kept.
      const balances = new Map(batched.state.accounts.map((a) => [a.name, a.balance]));
      expect(balances.get("Empty")).toBe("75.00");
      expect(balances.get("Saver")).toBe("1200.00");
    });
  },
);
