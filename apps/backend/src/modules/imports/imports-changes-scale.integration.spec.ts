import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { BUDGET_HOUSING_CATEGORY } from "@flump/finance-engine";
import { BadRequestException } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { Logger } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import type { StagedChange, UndoEntry } from "../../entities/import-batch.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { accountMonths, monthScalingAccountIds } from "./changes/account-months";
import {
  applyChanges,
  previewChanges,
  revertChanges,
  validateChanges,
} from "./changes/changes.service-helpers";
import { lockUser } from "./import-helpers";
import { ImportsService } from "./imports.service";
import { ACCOUNT_CHANGE_MONTHS_CAP, MAX_ACCOUNT_CHANGE_MONTHS } from "./imports.types";
import type { StageChangesInput } from "./imports.types";

// How many queries and how long a change set of account, balance and savings goal changes (and
// one of balance adds interleaved with work log adds) takes to stage, commit and undo, through the engine the review page's commit and undo call. This suite
// DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_scale_test \
//     bunx vitest run src/modules/imports/imports-changes-scale.integration.spec.ts
// With CHANGE_SET_BENCH=1 it also prints the figures at 100, 1,000 and 5,000 rows.
const MIXED_ACCOUNTS_OWNER = "owner-mixed-accounts";
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const BENCH = process.env.CHANGE_SET_BENCH === "1";
/** Twenty accounts: a change set of 5,000 balances needs 250 past months on each. */
const ACCOUNTS = 20;
/** Two of them are debts, stored negative, so the sign rule runs on their months. */
const DEBT_EVERY = 10;

type StagedRow = StageChangesInput["changes"][number];

/** Counts the queries TypeORM sends while `counting` is on. */
class QueryCounter implements Logger {
  counting = false;
  count = 0;
  logQuery() {
    if (this.counting) {
      this.count++;
    }
  }
  logQueryError() {}
  logQuerySlow() {}
  logSchemaBuild() {}
  logMigration() {}
  log() {}
}

/**
 * `rows` Self Assessment record adds and as many budget line adds, staged alternating (as an
 * agent adding a year's records and the budget lines they feed would). The first record is
 * annual, so the batch derives its end date as the form does, and two budget lines take
 * take-home pay and housing, which read the user's other lines.
 */
const seedTaxBudget = (rows: number): Array<StagedRow> =>
  Array.from({ length: rows }, (_, i): Array<StagedRow> => [
    {
      ref: `t${i}`,
      kind: "tax_record",
      action: "add",
      fields: {
        type: "expense",
        source: "self-employed",
        category: "office_costs",
        name: `Receipt ${i}`,
        amount: 10 + (i % 90),
        date: "2026-06-01",
        ...(i === 0 && { frequency: "annual" }),
      },
    },
    {
      ref: `b${i}`,
      kind: "budget_entry",
      action: "add",
      fields:
        i === 0
          ? {
              category: "Income",
              name: "Pay",
              amount: 0,
              isIncome: true,
              linkKind: "take_home",
            }
          : i === 1
            ? {
                category: BUDGET_HOUSING_CATEGORY,
                name: "Rent",
                amount: 0,
                linkKind: "housing",
              }
            : { category: "Groceries", name: `Line ${i}`, amount: 5 + (i % 40) },
    },
  ]).flat();

interface Measured<T> {
  result: T;
  queries: number;
  ms: number;
}

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "change sets of many account, balance and goal changes (real Postgres)",
  { timeout: 600_000 },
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

    /** Runs `work` in one transaction under the user's import lock, counting its queries. */
    const measure = async <T>(userId: string, work: (m: DataSource["manager"]) => Promise<T>) => {
      counter.count = 0;
      counter.counting = true;
      const started = performance.now();
      try {
        const result = await ds.transaction(async (m) => {
          await lockUser(m, userId);
          return work(m);
        });
        return { result, queries: counter.count, ms: Math.round(performance.now() - started) };
      } finally {
        counter.counting = false;
      }
    };

    /**
     * Twenty accounts with `rows / 20` balance changes each (six in ten edits of a past month,
     * three adds of a later month, one delete), an interest rate edit of five accounts, and goal
     * adds and edits. Returns the staged input.
     */
    const seed = async (userId: string, rows: number): Promise<Array<StagedRow>> => {
      const perAccount = Math.ceil(rows / ACCOUNTS);
      const edits = Math.round(perAccount * 0.6);
      const deletes = Math.round(perAccount * 0.1);
      const held = edits + deletes;
      const staged: Array<StagedRow> = [];
      for (let a = 0; a < ACCOUNTS; a++) {
        const debt = a % DEBT_EVERY === DEBT_EVERY - 1;
        const [account] = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, $2, $3, $4, 'GBP') RETURNING id, updated_at AS "updatedAt"`,
          [userId, `Account ${a}`, debt ? "Loan" : "Saving", debt ? -900 : 900],
        );
        const accountId: string = account.id;
        // Months 0 to held - 1 from January 2000 on are recorded; the adds take the months after.
        const details: Array<{ id: number; updatedAt: Date }> = await ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           SELECT $1, $2::varchar, 2000 + n / 12, 1 + n % 12, $4::numeric,
                  make_date(2000 + n / 12, 1 + n % 12, 1), 'manual'
             FROM generate_series(0, $3::int - 1) AS n
           RETURNING id, updated_at AS "updatedAt"`,
          [accountId, userId, held, debt ? -500 : 500],
        );
        details.forEach((row, i) => {
          staged.push(
            i < edits
              ? {
                  ref: `e${a}-${i}`,
                  kind: "balance",
                  action: "edit",
                  targetId: String(row.id),
                  version: etagFor(row.updatedAt),
                  fields: { value: 600 + i },
                }
              : { ref: `d${a}-${i}`, kind: "balance", action: "delete", targetId: String(row.id) },
          );
        });
        for (let n = held; n < perAccount; n++) {
          const month = `${2000 + Math.floor(n / 12)}-${String(1 + (n % 12)).padStart(2, "0")}`;
          staged.push({
            ref: `a${a}-${n}`,
            kind: "balance",
            action: "add",
            fields: { accountId, month, value: 700 + n },
          });
        }
        if (a < 5) {
          staged.push({
            ref: `acc${a}`,
            kind: "account",
            action: "edit",
            targetId: accountId,
            version: etagFor(account.updatedAt),
            fields: { interestRate: 3 + a / 4 },
          });
        }
        if (!debt) {
          const [goal] = await ds.query(
            `INSERT INTO account_goals (user_id, account_id, target_amount, target_date)
             VALUES ($1, $2, 1000, '2030-01-31') RETURNING id, updated_at AS "updatedAt"`,
            [userId, accountId],
          );
          staged.push(
            {
              ref: `ge${a}`,
              kind: "savings_goal",
              action: "edit",
              targetId: goal.id,
              version: etagFor(goal.updatedAt),
              fields: { targetAmount: 2000 + a },
            },
            {
              ref: `ga${a}`,
              kind: "savings_goal",
              action: "add",
              fields: { accountId, targetAmount: 500 + a, targetDate: "2031-06-30" },
            },
          );
        }
      }
      return staged;
    };

    /** Stages, commits and undoes a change set of about `rows` balance changes. */
    const run = async (rows: number, userId = `owner-scale-${rows}`) => {
      const input = await seed(userId, rows);
      const staging: Measured<Array<StagedChange>> = await measure(userId, async (m) => {
        const { accepted, errors } = await validateChanges(
          CHANGE_HANDLERS_FOR_TESTS,
          m,
          userId,
          [],
          input,
        );
        expect(errors).toEqual([]);
        return accepted;
      });
      const changes = staging.result;
      const commit: Measured<Array<UndoEntry>> = await measure(userId, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, changes),
      );
      expect(commit.result).toHaveLength(changes.length);
      const undo = await measure(userId, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, commit.result),
      );
      expect(undo.result).toEqual({
        restored: changes.filter((c) => c.action !== "add").length,
        removed: changes.filter((c) => c.action === "add").length,
        kept: 0,
      });
      const balances = changes.filter((c) => c.kind === "balance").length;
      return { rows: changes.length, balances, staging, commit, undo };
    };

    /**
     * `pairs` balance adds (past months of twenty accounts with none) and as many work log adds,
     * staged alternating (as an agent interleaving two kinds would) or each kind together.
     */
    const seedInterleaved = async (
      userId: string,
      pairs: number,
      alternate: boolean,
    ): Promise<Array<StagedRow>> => {
      const accountIds: Array<string> = [];
      for (let a = 0; a < ACCOUNTS; a++) {
        const [account] = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, $2, 'Saving', 900, 'GBP') RETURNING id`,
          [userId, `Account ${a}`],
        );
        accountIds.push(account.id);
      }
      const balances: Array<StagedRow> = [];
      const workLogs: Array<StagedRow> = [];
      for (let i = 0; i < pairs; i++) {
        const n = Math.floor(i / ACCOUNTS);
        const month = `${2000 + Math.floor(n / 12)}-${String(1 + (n % 12)).padStart(2, "0")}`;
        balances.push({
          ref: `a${i}`,
          kind: "balance",
          action: "add",
          fields: { accountId: must(accountIds[i % ACCOUNTS], "account"), month, value: 700 + i },
        });
        workLogs.push({
          ref: `w${i}`,
          kind: "work_log",
          action: "add",
          fields: { date: "2026-01-05", description: `Work ${i}`, hoursWorked: 1, hourlyRate: 50 },
        });
      }
      return alternate
        ? balances.flatMap((row, i) => [row, must(workLogs[i], "work log")])
        : [...balances, ...workLogs];
    };

    /** Stages, commits and undoes an interleaved set (see seedInterleaved). */
    const runInterleaved = async (pairs: number, alternate: boolean) => {
      const userId = `owner-interleaved-${pairs}-${alternate}`;
      const input = await seedInterleaved(userId, pairs, alternate);
      const staging = await measure(userId, async (m) => {
        const { accepted, errors } = await validateChanges(
          CHANGE_HANDLERS_FOR_TESTS,
          m,
          userId,
          [],
          input,
        );
        expect(errors).toEqual([]);
        return accepted;
      });
      const changes = staging.result;
      const commit = await measure(userId, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, changes),
      );
      const undo = await measure(userId, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, commit.result),
      );
      expect(undo.result).toEqual({ restored: 0, removed: changes.length, kept: 0 });
      const balances = changes.filter((c) => c.kind === "balance").length;
      return { rows: changes.length, balances, staging, commit, undo };
    };

    const report = (figures: Awaited<ReturnType<typeof run>>) =>
      `rows ${figures.rows} (balances ${figures.balances}): ` +
      `stage ${figures.staging.queries} queries ${figures.staging.ms} ms; ` +
      `commit ${figures.commit.queries} queries ${figures.commit.ms} ms; ` +
      `undo ${figures.undo.queries} queries ${figures.undo.ms} ms`;

    it("stages, commits and undoes 1,000 balance changes in as many queries as 100", async () => {
      const small = await run(100);
      const large = await run(1000);
      expect(large.balances).toBe(1000);
      // The balances read and write in batches: ten times the balances, not one more query. The
      // other rows (5 account edits, 36 goal adds and edits) are the same in both sets.
      expect(large.staging.queries).toBe(small.staging.queries);
      expect(large.commit.queries).toBe(small.commit.queries);
      expect(large.undo.queries).toBe(small.undo.queries);
    });

    it("commits and undoes balance adds interleaved with work log adds as if staged together", async () => {
      // 300 balance adds alternating with 300 work log adds, and the same 600 rows staged as
      // two blocks. The commit saves a kind's changes of one order and action together
      // (orderForCommit), so the balances are one batch either way, not 300 batches of one.
      const together = await runInterleaved(300, false);
      const alternating = await runInterleaved(300, true);
      expect(alternating.balances).toBe(300);
      expect(alternating.commit.queries).toBe(together.commit.queries);
      expect(alternating.undo.queries).toBe(together.undo.queries);
    });

    /** Stages, reviews, commits and undoes `rows` tax adds and `rows` budget adds. */
    const runTaxBudget = async (rows: number) => {
      const userId = `owner-tax-budget-${rows}`;
      const input = seedTaxBudget(rows);
      const staging = await measure(userId, async (m) => {
        const { accepted, errors } = await validateChanges(
          CHANGE_HANDLERS_FOR_TESTS,
          m,
          userId,
          [],
          input,
        );
        expect(errors).toEqual([]);
        return accepted;
      });
      const review = await measure(userId, (m) =>
        previewChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, staging.result),
      );
      expect(review.result.every((row) => row.status === "ready")).toBe(true);
      expect(review.result.some((row) => row.possibleDuplicate)).toBe(false);
      const commit = await measure(userId, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, staging.result),
      );
      const undo = await measure(userId, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, commit.result),
      );
      expect(undo.result).toEqual({ restored: 0, removed: rows * 2, kept: 0 });
      const [left] = await ds.query(
        `SELECT (SELECT count(*) FROM tax_records WHERE user_id = $1)::int AS "tax",
                (SELECT count(*) FROM budget_entries WHERE user_id = $1)::int AS "budget"`,
        [userId],
      );
      expect(left).toEqual({ tax: 0, budget: 0 });
      return { staging, review, commit, undo };
    };

    const reportTaxBudget = (figures: Awaited<ReturnType<typeof runTaxBudget>>) =>
      `stage ${figures.staging.queries} queries ${figures.staging.ms} ms; ` +
      `review ${figures.review.queries} queries ${figures.review.ms} ms; ` +
      `commit ${figures.commit.queries} queries ${figures.commit.ms} ms; ` +
      `undo ${figures.undo.queries} queries ${figures.undo.ms} ms`;

    it("reviews, commits and undoes 1,000 tax and budget adds in as many queries as 100", async () => {
      const small = await runTaxBudget(100);
      const large = await runTaxBudget(1000);
      // Both kinds' adds read and write in batches: ten times the rows, not one more query.
      expect(large.staging.queries).toBe(small.staging.queries);
      expect(large.review.queries).toBe(small.review.queries);
      expect(large.commit.queries).toBe(small.commit.queries);
      expect(large.undo.queries).toBe(small.undo.queries);
    });

    it.runIf(BENCH)("measures 2,500 tax adds interleaved with 2,500 budget adds", async () => {
      const figures = await runTaxBudget(2500);
      process.stderr.write(`CHANGE_SET_BENCH tax and budget adds ${reportTaxBudget(figures)}\n`);
    });

    it.runIf(BENCH)(
      "measures 2,500 balance adds interleaved with 2,500 work log adds",
      async () => {
        const figures = await runInterleaved(2500, true);
        process.stderr.write(`CHANGE_SET_BENCH interleaved ${report(figures)}\n`);
      },
    );

    /**
     * Runs `work` in one transaction (as measure does) while another connection tries, every
     * 5 ms and without waiting, to lock `accountId` as the bank sync would. Returns how long the
     * account was held: from the first try refused to the end of the transaction.
     */
    const measureHeld = async <T>(
      userId: string,
      accountId: string,
      work: (m: DataSource["manager"]) => Promise<T>,
    ) => {
      let firstRefused: number | null = null;
      let running = true;
      const probe = (async () => {
        while (running) {
          try {
            await ds.query(`SELECT id FROM accounts WHERE id = $1 FOR NO KEY UPDATE NOWAIT`, [
              accountId,
            ]);
          } catch {
            firstRefused ??= performance.now();
          }
          await new Promise((resolve) => {
            setTimeout(resolve, 5);
          });
        }
      })();
      try {
        const measured = await measure(userId, work);
        const ended = performance.now();
        return {
          ...measured,
          heldMs: firstRefused === null ? 0 : Math.round(ended - firstRefused),
        };
      } finally {
        running = false;
        await probe;
      }
    };

    /**
     * One balance add and 4,999 work log adds, the balance staged first or last: commits and
     * undoes them, and reports how long the account stayed locked each time.
     */
    const runMixed = async (balanceAt: "first" | "last") => {
      const userId = `owner-mixed-${balanceAt}`;
      const [account] = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, 'Saver', 'Saving', 900, 'GBP') RETURNING id`,
        [userId],
      );
      const balance: StagedRow = {
        ref: "b0",
        kind: "balance",
        action: "add",
        fields: { accountId: account.id, month: "2020-01", value: 700 },
      };
      const workLogs: Array<StagedRow> = Array.from({ length: 4999 }, (_, i) => ({
        ref: `w${i}`,
        kind: "work_log",
        action: "add",
        fields: { date: "2026-01-05", description: `Work ${i}`, hoursWorked: 1, hourlyRate: 50 },
      }));
      const input = balanceAt === "first" ? [balance, ...workLogs] : [...workLogs, balance];
      const staging = await measure(userId, async (m) => {
        const { accepted, errors } = await validateChanges(
          CHANGE_HANDLERS_FOR_TESTS,
          m,
          userId,
          [],
          input,
        );
        expect(errors).toEqual([]);
        return accepted;
      });
      const commit = await measureHeld(userId, account.id, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, staging.result),
      );
      const undo = await measureHeld(userId, account.id, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, commit.result),
      );
      expect(undo.result).toEqual({ restored: 0, removed: 5000, kept: 0 });
      return { commit, undo };
    };

    it.runIf(BENCH).each(["first", "last"] as const)(
      "measures one balance add staged %s with 4,999 work log adds, and the account's lock",
      async (balanceAt) => {
        const { commit, undo } = await runMixed(balanceAt);
        process.stderr.write(
          `CHANGE_SET_BENCH mixed (balance ${balanceAt}): ` +
            `commit ${commit.queries} queries ${commit.ms} ms, account held ${commit.heldMs} ms; ` +
            `undo ${undo.queries} queries ${undo.ms} ms, account held ${undo.heldMs} ms\n`,
        );
      },
    );

    /**
     * `accounts` account changes (all edits or all deletes), filled to 5,000 changes with balance
     * adds over twenty other accounts or with one balance add and work log adds: commits and
     * undoes them, and reports how long the first balance's account stayed locked each time.
     * Account changes (commitOrder -1) save and undo one at a time, so they set the change set's
     * worst case, and the bound MAX_ACCOUNT_CHANGES (the costly ones: runHistory).
     */
    const runAccounts = async (
      accounts: number,
      action: "edit" | "delete",
      filler: "balance" | "work_log",
    ) => {
      const userId = `owner-accounts-${action}-${accounts}-${filler}`;
      const savers: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         SELECT $1, 'Saver ' || n, 'Saving', 900, 'GBP' FROM generate_series(1, $2::int) AS n
         RETURNING id`,
        [userId, filler === "balance" ? ACCOUNTS : 1],
      );
      const others: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         SELECT $1, 'Other ' || n, 'Saving', 100, 'GBP' FROM generate_series(1, $2::int) AS n
         RETURNING id, updated_at AS "updatedAt"`,
        [userId, accounts],
      );
      const balances = filler === "balance" ? 5000 - accounts : 1;
      const workLogs = 5000 - accounts - balances;
      const input: Array<StagedRow> = [
        // Balance i goes to saver i % 20, in month i / 20 from January 2000 on.
        ...Array.from({ length: balances }, (_, i): StagedRow => {
          const month = Math.floor(i / savers.length);
          const year = 2000 + Math.floor(month / 12);
          return {
            ref: `b${i}`,
            kind: "balance",
            action: "add",
            fields: {
              accountId: must(savers[i % savers.length], "saver").id,
              month: `${year}-${String((month % 12) + 1).padStart(2, "0")}`,
              value: 700,
            },
          };
        }),
        ...others.map((other, i): StagedRow =>
          action === "edit"
            ? {
                ref: `acc${i}`,
                kind: "account",
                action: "edit",
                targetId: other.id,
                version: etagFor(other.updatedAt),
                fields: { interestRate: 3 },
              }
            : {
                ref: `acc${i}`,
                kind: "account",
                action: "delete",
                targetId: other.id,
                version: etagFor(other.updatedAt),
              },
        ),
        ...Array.from({ length: workLogs }, (_, i): StagedRow => ({
          ref: `w${i}`,
          kind: "work_log",
          action: "add",
          fields: { date: "2026-01-05", description: `Work ${i}`, hoursWorked: 1, hourlyRate: 50 },
        })),
      ];
      const staging = await measure(userId, async (m) => {
        const { accepted, errors } = await validateChanges(
          CHANGE_HANDLERS_FOR_TESTS,
          m,
          userId,
          [],
          input,
        );
        expect(errors).toEqual([]);
        return accepted;
      });
      const probed = must(savers[0], "saver").id;
      const commit = await measureHeld(userId, probed, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, staging.result),
      );
      const undo = await measureHeld(userId, probed, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, commit.result),
      );
      expect(undo.result).toEqual({ restored: accounts, removed: balances + workLogs, kept: 0 });
      return { commit, undo };
    };

    it.runIf(BENCH).each([
      [100, "edit", "balance"],
      [250, "edit", "balance"],
      [100, "delete", "balance"],
      [250, "delete", "balance"],
      [100, "edit", "work_log"],
      [100, "delete", "work_log"],
    ] as const)(
      "measures %i account %ss with %s adds to 5,000",
      async (accounts, action, filler) => {
        const { commit, undo } = await runAccounts(accounts, action, filler);
        process.stderr.write(
          `CHANGE_SET_BENCH accounts (${accounts} ${action}s, ${filler} adds): ` +
            `commit ${commit.queries} queries ${commit.ms} ms, account held ${commit.heldMs} ms; ` +
            `undo ${undo.queries} queries ${undo.ms} ms, account held ${undo.heldMs} ms\n`,
        );
      },
    );

    /**
     * The costly account changes: `accounts` type changes (Saving to Loan, so every month of the
     * history is re-signed) or deletes (each taking its history and links with it), or cheap
     * interest rate edits (`rate`, which read no month) for comparison, of accounts
     * with `months` month-end balances each, filled to 5,000 changes with balance adds over twenty
     * other accounts. A delete's account also has a budget line (one at most) and `links` Self
     * Assessment records naming it, and the first hundred have a goal each (MAX_GOALS_PER_USER).
     * Stages, commits and undoes them, and reports how long the first balance's account stayed
     * locked each time and the size of the undo entries the commit stores.
     */
    const runHistory = async (
      accounts: number,
      action: "type" | "delete" | "rate",
      months: number,
      links: number,
      filler: "balance" | "tax_record" = "balance",
    ) => {
      const userId = `owner-history-${action}-${accounts}-${months}-${filler}`;
      const savers: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         SELECT $1, 'Saver ' || n, 'Saving', 900, 'GBP' FROM generate_series(1, $2::int) AS n
         RETURNING id`,
        [userId, ACCOUNTS],
      );
      const others: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         SELECT $1, 'Other ' || n, 'Saving', 500, 'GBP' FROM generate_series(1, $2::int) AS n
         RETURNING id, updated_at AS "updatedAt"`,
        [userId, accounts],
      );
      const ids = others.map((other) => other.id);
      // Months from January 1990 on, all positive: a type change to Loan re-signs every one.
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         SELECT a.id, $1::varchar, 1990 + n / 12, 1 + n % 12, 500,
                make_date(1990 + n / 12, 1 + n % 12, 1), 'manual'
           FROM unnest($2::uuid[]) AS a(id) CROSS JOIN generate_series(0, $3::int - 1) AS n`,
        [userId, ids, months],
      );
      if (action === "delete") {
        await ds.query(
          `INSERT INTO account_goals (user_id, account_id, target_amount, target_date)
           SELECT $1, a.id, 1000, '2030-01-31' FROM unnest($2::uuid[]) AS a(id)`,
          [userId, ids.slice(0, 100)],
        );
        // One budget line an account at most (UQ_budget_entries_link_account).
        await ds.query(
          `INSERT INTO budget_entries (user_id, category, name, amount, link_kind, link_account_id)
           SELECT $1, 'savings', 'To saver', 0, 'savings', a.id FROM unnest($2::uuid[]) AS a(id)`,
          [userId, ids],
        );
        await ds.query(
          `INSERT INTO tax_records (user_id, type, source, category, name, amount, date, account_id)
           SELECT $1, 'income', 'savings', 'interest', 'Interest ' || n, 1, '2026-01-01', a.id
             FROM unnest($2::uuid[]) AS a(id) CROSS JOIN generate_series(1, $3::int) AS n`,
          [userId, ids, links],
        );
      }
      const balances = filler === "balance" ? 5000 - accounts : 1;
      const taxRecords = 5000 - accounts - balances;
      const input: Array<StagedRow> = [
        // Balance i goes to saver i % 20, in month i / 20 from January 2000 on.
        ...Array.from({ length: balances }, (_, i): StagedRow => {
          const month = Math.floor(i / savers.length);
          const year = 2000 + Math.floor(month / 12);
          return {
            ref: `b${i}`,
            kind: "balance",
            action: "add",
            fields: {
              accountId: must(savers[i % savers.length], "saver").id,
              month: `${year}-${String((month % 12) + 1).padStart(2, "0")}`,
              value: 700,
            },
          };
        }),
        ...others.map((other, i): StagedRow =>
          action !== "delete"
            ? {
                ref: `acc${i}`,
                kind: "account",
                action: "edit",
                targetId: other.id,
                version: etagFor(other.updatedAt),
                fields: action === "type" ? { type: "Loan" } : { interestRate: 3 },
              }
            : {
                ref: `acc${i}`,
                kind: "account",
                action: "delete",
                targetId: other.id,
                version: etagFor(other.updatedAt),
              },
        ),
        // Self Assessment records, a kind that still saves and undoes one row at a time.
        ...Array.from({ length: taxRecords }, (_, i): StagedRow => ({
          ref: `t${i}`,
          kind: "tax_record",
          action: "add",
          fields: {
            type: "expense",
            source: "self-employed",
            category: "office_costs",
            name: `Cost ${i}`,
            amount: 10,
            frequency: "annual",
            date: "2026-06-01",
          },
        })),
      ];
      const staging = await measure(userId, async (m) => {
        const { accepted, errors } = await validateChanges(
          CHANGE_HANDLERS_FOR_TESTS,
          m,
          userId,
          [],
          input,
        );
        expect(errors).toEqual([]);
        return accepted;
      });
      // The months the bound counts for this set (MAX_ACCOUNT_CHANGE_MONTHS), read as staging does.
      const bounded = await accountMonths(
        ds.manager,
        userId,
        monthScalingAccountIds(staging.result),
      );
      const probed = must(savers[0], "saver").id;
      const commit = await measureHeld(userId, probed, (m) =>
        applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, staging.result),
      );
      const [resigned]: Array<{ negative: number }> = await ds.query(
        `SELECT count(*)::int AS negative FROM account_details
          WHERE user_id = $1 AND account_id = ANY($2::uuid[]) AND value < 0`,
        [userId, ids],
      );
      expect(must(resigned, "count").negative).toBe(action === "type" ? accounts * months : 0);
      const undoBytes = Buffer.byteLength(JSON.stringify(commit.result));
      const undo = await measureHeld(userId, probed, (m) =>
        revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, userId, commit.result),
      );
      expect(undo.result).toEqual({
        restored: accounts,
        removed: balances + taxRecords,
        kept: 0,
      });
      const [restored]: Array<{ details: number; positive: number }> = await ds.query(
        `SELECT count(*)::int AS details, count(*) FILTER (WHERE value > 0)::int AS positive
           FROM account_details WHERE user_id = $1 AND account_id = ANY($2::uuid[])`,
        [userId, ids],
      );
      expect(restored).toEqual({ details: accounts * months, positive: accounts * months });
      return { staging, commit, undo, undoBytes, bounded };
    };

    it.runIf(BENCH).each([
      [50, "type", 120, 0],
      [100, "type", 120, 0],
      [150, "type", 120, 0],
      [250, "type", 120, 0],
      [100, "type", 600, 0],
      [100, "type", 6000, 0],
      [50, "delete", 120, 2],
      [100, "delete", 120, 2],
      [150, "delete", 120, 2],
      [250, "delete", 120, 2],
      [100, "delete", 600, 10],
      [100, "delete", 6000, 10],
    ] as const)(
      "measures %i account %s changes with %i months each, %i links, and balance adds to 5,000",
      async (accounts, action, months, links) => {
        const { staging, commit, undo, undoBytes } = await runHistory(
          accounts,
          action,
          months,
          links,
        );
        process.stderr.write(
          `CHANGE_SET_BENCH history (${accounts} ${action}, ${months} months, ${links} links): ` +
            `stage ${staging.queries} queries ${staging.ms} ms; ` +
            `commit ${commit.queries} queries ${commit.ms} ms, account held ${commit.heldMs} ms; ` +
            `undo ${undo.queries} queries ${undo.ms} ms, account held ${undo.heldMs} ms; ` +
            `undo entries ${Math.round(undoBytes / 1024)} KiB\n`,
        );
      },
    );

    /**
     * The worst cases the months bound lets through (owner, 16 Dec 2026): the bound split across
     * 100 accounts (100 x 120 = 12,000), over 20 accounts (20 x 600 = 12,000) and on two accounts
     * (2 x 6,000 = 12,000), for type changes and deletes; and, for comparison, 100 cheap edits of
     * accounts with 600 months each, which the bound does not count (0 months).
     */
    it.runIf(BENCH).each([
      [100, "type", 120, 0, MAX_ACCOUNT_CHANGE_MONTHS],
      [20, "type", 600, 0, MAX_ACCOUNT_CHANGE_MONTHS],
      [2, "type", 6000, 0, MAX_ACCOUNT_CHANGE_MONTHS],
      [100, "delete", 120, 2, MAX_ACCOUNT_CHANGE_MONTHS],
      [20, "delete", 600, 10, MAX_ACCOUNT_CHANGE_MONTHS],
      [2, "delete", 6000, 10, MAX_ACCOUNT_CHANGE_MONTHS],
      [100, "rate", 600, 0, 0],
    ] as const)(
      "measures %i account %s changes with %i months each at the months bound, %i links",
      async (accounts, action, months, links, counted) => {
        const { staging, commit, undo, undoBytes, bounded } = await runHistory(
          accounts,
          action,
          months,
          links,
        );
        // Hand-worked: accounts x months for the type changes and deletes, 0 for the cheap edits.
        expect(bounded).toBe(counted);
        process.stderr.write(
          `CHANGE_SET_BENCH bound (${accounts} ${action}, ${months} months, ${links} links, ${bounded} counted): ` +
            `stage ${staging.queries} queries ${staging.ms} ms; ` +
            `commit ${commit.queries} queries ${commit.ms} ms, account held ${commit.heldMs} ms; ` +
            `undo ${undo.queries} queries ${undo.ms} ms, account held ${undo.heldMs} ms; ` +
            `undo entries ${Math.round(undoBytes / 1024)} KiB\n`,
        );
      },
    );

    /**
     * One `stage_changes` call through the service of `accounts` type changes (Saving to Loan) or
     * deletes of accounts with `months` month-end balances each: staged at or under the months
     * bound, refused over it. Every account change is dry-run in a rolled-back savepoint at
     * staging (`checkFields`), so this is what a call costs before the bound refuses it.
     */
    it.runIf(BENCH).each([
      [100, "type", 120, true],
      [20, "type", 600, true],
      [21, "type", 600, false],
      [100, "type", 600, false],
      [100, "delete", 600, false],
    ] as const)(
      "measures staging %i account %s changes with %i months each (staged: %s)",
      async (accounts, action, months, staged) => {
        const userId = `owner-stage-${action}-${accounts}-${months}`;
        const rows: Array<{ id: string; updatedAt: Date }> = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           SELECT $1, 'Other ' || n, 'Saving', 500, 'GBP' FROM generate_series(1, $2::int) AS n
           RETURNING id, updated_at AS "updatedAt"`,
          [userId, accounts],
        );
        await ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           SELECT a.id, $1::varchar, 1990 + n / 12, 1 + n % 12, 500,
                  make_date(1990 + n / 12, 1 + n % 12, 1), 'manual'
             FROM unnest($2::uuid[]) AS a(id) CROSS JOIN generate_series(0, $3::int - 1) AS n`,
          [userId, rows.map((r) => r.id), months],
        );
        const changes = rows.map((row, i): StagedRow =>
          action === "type"
            ? {
                ref: `acc${i}`,
                kind: "account",
                action: "edit",
                targetId: row.id,
                version: etagFor(row.updatedAt),
                fields: { type: "Loan" },
              }
            : {
                ref: `acc${i}`,
                kind: "account",
                action: "delete",
                targetId: row.id,
                version: etagFor(row.updatedAt),
              },
        );
        const svc = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService(),
        );
        counter.count = 0;
        counter.counting = true;
        const started = performance.now();
        let queries: number;
        let ms: number;
        try {
          const call = svc.stageChanges(userId, { idempotencyKey: "stage-bench-key", changes });
          if (staged) {
            expect((await call).changeErrors).toEqual([]);
          } else {
            expect((await caught(call, BadRequestException)).message).toBe(
              ACCOUNT_CHANGE_MONTHS_CAP,
            );
          }
        } finally {
          ms = Math.round(performance.now() - started);
          queries = counter.count;
          counter.counting = false;
        }
        process.stderr.write(
          `CHANGE_SET_BENCH staging (${accounts} ${action}, ${months} months, ` +
            `${staged ? "staged" : "refused"}): ${queries} queries ${ms} ms\n`,
        );
      },
    );

    it.runIf(BENCH)(
      "measures 100 account type changes with 120 months each, one balance add and Self Assessment record adds to 5,000",
      async () => {
        const { commit, undo } = await runHistory(100, "type", 120, 0, "tax_record");
        process.stderr.write(
          `CHANGE_SET_BENCH history (100 type, 120 months, 1 balance, 4,899 tax records): ` +
            `commit ${commit.queries} queries ${commit.ms} ms, account held ${commit.heldMs} ms; ` +
            `undo ${undo.queries} queries ${undo.ms} ms, account held ${undo.heldMs} ms\n`,
        );
      },
    );

    it.runIf(BENCH)(
      "measures one balance add with 4,999 account edits, and the account's lock",
      async () => {
        // The undo's worst case: account changes (commitOrder -1) undo one at a time, after the
        // balances (orderForUndo), so the balance's account stays locked while they run.
        const ownerId = MIXED_ACCOUNTS_OWNER;
        const [account] = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, 'Saver', 'Saving', 900, 'GBP') RETURNING id`,
          [ownerId],
        );
        const others: Array<{ id: string; updatedAt: Date }> = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           SELECT $1, 'Other ' || n, 'Saving', 100, 'GBP' FROM generate_series(1, 4999) AS n
           RETURNING id, updated_at AS "updatedAt"`,
          [ownerId],
        );
        const input: Array<StagedRow> = [
          {
            ref: "b0",
            kind: "balance",
            action: "add",
            fields: { accountId: account.id, month: "2020-01", value: 700 },
          },
          ...others.map((other, i): StagedRow => ({
            ref: `acc${i}`,
            kind: "account",
            action: "edit",
            targetId: other.id,
            version: etagFor(other.updatedAt),
            fields: { interestRate: 3 },
          })),
        ];
        const staging = await measure(ownerId, async (m) => {
          const { accepted, errors } = await validateChanges(
            CHANGE_HANDLERS_FOR_TESTS,
            m,
            ownerId,
            [],
            input,
          );
          expect(errors).toEqual([]);
          return accepted;
        });
        const commit = await measureHeld(ownerId, account.id, (m) =>
          applyChanges(CHANGE_HANDLERS_FOR_TESTS, m, ownerId, staging.result),
        );
        const undo = await measureHeld(ownerId, account.id, (m) =>
          revertChanges(CHANGE_HANDLERS_FOR_TESTS, m, ownerId, commit.result),
        );
        expect(undo.result).toEqual({ restored: 4999, removed: 1, kept: 0 });
        process.stderr.write(
          `CHANGE_SET_BENCH mixed (balance and account edits): ` +
            `commit ${commit.queries} queries ${commit.ms} ms, account held ${commit.heldMs} ms; ` +
            `undo ${undo.queries} queries ${undo.ms} ms, account held ${undo.heldMs} ms\n`,
        );
      },
    );

    it.runIf(BENCH).each([100, 1000, 5000])("measures %i balance changes", async (rows) => {
      const figures = await run(rows);
      process.stderr.write(`CHANGE_SET_BENCH ${report(figures)}\n`);
    });
  },
);
