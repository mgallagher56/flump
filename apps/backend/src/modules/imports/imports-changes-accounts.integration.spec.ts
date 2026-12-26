import "reflect-metadata";
import { etagFor, MAX_GOALS_PER_ACCOUNT, MAX_GOALS_PER_USER } from "@flump/api-contract";
import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { changeRefusalOf } from "../../changes/change-handler";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { readName, writeName } from "../../security/name-cipher";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { accountHandler } from "../finance/account-change.handler";
import { balanceHandler } from "../snapshots/balance-change.handler";
import { londonDate, londonYearMonth, monthKey } from "../snapshots/london-date";
import {
  ACCOUNT_CHANGE_MONTHS_CAP,
  ImportsService,
  MAX_ACCOUNT_CHANGE_MONTHS,
  MAX_ACCOUNT_CHANGES,
  MAX_IMPORT_ROWS,
} from "./imports.service";
import type { StageChangesInput } from "./imports.types";

// Agent change sets PR G: staging, review, commit and undo of account, month-end balance and
// savings goal changes against real Postgres, through the same writes as the forms. This suite
// DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_g_test \
//     bunx vitest run src/modules/imports/imports-changes-accounts.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-account-changes";
const OTHER_ID = "other-account-changes";
const DAY = 24 * 60 * 60 * 1000;
/** The month the app's own Update balance writes: the London calendar month now. */
const current = londonYearMonth();
const currentKey = monthKey(current);
const currentLabel = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
}).format(new Date(Date.UTC(current.year, current.month - 1, 1)));

interface AccountRow {
  id: string;
  name: string;
  type: string;
  balance: number;
  interestRate: number | null;
  connectionId: string | null;
  linkedAccountId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface GoalRow {
  id: string;
  targetAmount: number | null;
  targetDate: string | null;
  label: string | null;
  createdAt: Date;
}

interface DetailRow {
  id: number;
  year: number;
  month: number;
  value: number;
  source: string;
  updatedAt: Date;
}

type StagedRow = StageChangesInput["changes"][number];

/** An account edit as an agent stages it, at the version read. */
const edit = (
  ref: string,
  row: { id: string; updatedAt: Date },
  fields: StagedRow["fields"],
): StagedRow => ({
  ref,
  kind: "account",
  action: "edit",
  targetId: row.id,
  version: etagFor(row.updatedAt),
  fields,
});

/** A balance edit as an agent stages it, at the version read. */
const balanceEdit = (ref: string, row: DetailRow, value: number): StagedRow => ({
  ref,
  kind: "balance",
  action: "edit",
  targetId: String(row.id),
  version: etagFor(row.updatedAt),
  fields: { value },
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over accounts, balances and savings goals (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    afterEach(async () => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const account = async (id: string): Promise<AccountRow | undefined> => {
      const rows: Array<AccountRow> = await ds.query(
        `SELECT id, name, type, balance::float AS balance, interest_rate::float AS "interestRate",
                connection_id AS "connectionId", linked_account_id AS "linkedAccountId",
                created_at AS "createdAt", updated_at AS "updatedAt"
         FROM accounts WHERE id = $1`,
        [id],
      );
      return rows[0];
    };

    const details = async (accountId: string): Promise<Array<DetailRow>> =>
      await ds.query(
        `SELECT id, year, month, value::float AS value, source, updated_at AS "updatedAt"
         FROM account_details WHERE account_id = $1 ORDER BY year, month`,
        [accountId],
      );

    /** How many of an account's month-end values are negative. */
    const negative = async (accountId: string) =>
      (await details(accountId)).filter((row) => row.value < 0).length;

    /** An account's months as [month, value] pairs, oldest first. */
    const values = async (accountId: string) =>
      (await details(accountId)).map((d) => [d.month, d.value]);

    const insertAccount = async (
      userId: string,
      over: {
        name?: string;
        type?: string;
        balance?: number;
        connected?: boolean;
        linkedAccountId?: string;
      } = {},
    ): Promise<AccountRow> => {
      let connectionId: string | null = null;
      if (over.connected) {
        const [c]: Array<{ id: string }> = await ds.query(
          `INSERT INTO bank_connections (user_id, institution_id)
           VALUES ($1, 'test-bank-' || gen_random_uuid()) RETURNING id`,
          [userId],
        );
        connectionId = must(c, "connection").id;
      }
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency, connection_id, linked_account_id, created_at)
         VALUES ($1, $2, $3, $4, 'GBP', $5, $6, now() - interval '40 days') RETURNING id`,
        [
          userId,
          over.name ?? "Easy saver",
          over.type ?? "Saving",
          over.balance ?? 1000,
          connectionId,
          over.linkedAccountId ?? null,
        ],
      );
      return must(await account(must(row, "inserted row").id), "inserted account");
    };

    const insertDetail = async (
      userId: string,
      accountId: string,
      year: number,
      month: number,
      value: number,
      source = "manual",
      asOfDate: string | null = null,
    ): Promise<DetailRow> => {
      // Month end unless a date is given (a current month's value is dated no later than today).
      await ds.query(
        `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
         VALUES ($1, $2, $3, $4, $5,
                 COALESCE($7::date, make_date($3, $4, 1) + interval '1 month' - interval '1 day'), $6)`,
        [accountId, userId, year, month, value, source, asOfDate],
      );
      return must(
        (await details(accountId)).find((d) => d.year === year && d.month === month),
        "inserted detail",
      );
    };

    let goalsInserted = 0;
    const insertGoal = async (userId: string, accountId: string, target: number) => {
      // Whole milliseconds apart, as the ISO times a change-set snapshot keeps (and the order of
      // goals by creation) read them: two inserts in the same millisecond would tie.
      goalsInserted++;
      const [row]: Array<{ id: string; updatedAt: Date; createdAt: Date }> = await ds.query(
        `INSERT INTO account_goals (user_id, account_id, target_amount, target_date, label, created_at)
         VALUES ($1, $2, $3, '2027-06-30', 'Holiday',
                 date_trunc('milliseconds', now()) - interval '20 days' + $4 * interval '1 second')
         RETURNING id, created_at AS "createdAt", updated_at AS "updatedAt"`,
        [userId, accountId, target, goalsInserted],
      );
      return must(row, "inserted goal");
    };

    const goals = async (accountId: string): Promise<Array<GoalRow>> =>
      await ds.query(
        `SELECT id, target_amount::float AS "targetAmount", target_date::text AS "targetDate",
                label, created_at AS "createdAt"
         FROM account_goals WHERE account_id = $1 ORDER BY created_at`,
        [accountId],
      );

    const stage = (key: string, changes: StageChangesInput["changes"], now: Date) =>
      svc.stageChanges(OWNER_ID, { idempotencyKey: key, changes }, now);

    describe("account", () => {
      it("previews and commits an edit through the account form's rules, and undoes it", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Easy saver" });
        const staged = await stage(
          "acc-edit",
          [
            {
              ref: "e",
              kind: "account",
              action: "edit",
              targetId: saver.id,
              version: etagFor(saver.updatedAt),
              fields: { interestRate: 4.25, ownership: "joint", sharePercent: 40 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((c) => [c.ref, c.status, c.title])).toEqual([
          ["e", "ready", "Easy saver"],
        ]);
        expect(preview.changes[0]?.fields.map((f) => [f.name, f.before, f.after])).toEqual([
          ["interestRate", null, 4.25],
          ["ownership", "sole", "joint"],
          ["sharePercent", null, 40],
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(must(await account(saver.id)).interestRate).toBe(4.25);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        const after = must(await account(saver.id));
        expect(after.interestRate).toBeNull();
        expect(after.name).toBe("Easy saver");
      });

      it("marks an account as a child's money and undoes it, and puts back a deleted one marked", async () => {
        const now = new Date();
        const childMoney = (id: string): Promise<Array<{ child_money: boolean }>> =>
          ds.query(`SELECT child_money FROM accounts WHERE id = $1`, [id]);
        const heldBefore = async (id: string) => {
          const [saved]: Array<{ held_before: boolean }> = await ds.query(
            `SELECT held_before FROM accounts WHERE id = $1`,
            [id],
          );
          return saved?.held_before;
        };
        const saver = await insertAccount(OWNER_ID, { name: "For Sam" });
        const marked = await stage("acc-child", [edit("e", saver, { childMoney: true })], now);
        expect(marked.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, marked.batchId, {}, now);
        expect(preview.changes[0]?.fields.map((f) => [f.name, f.before, f.after])).toEqual([
          ["childMoney", false, true],
        ]);
        await svc.commit(OWNER_ID, marked.batchId, { version: 1, rows: ["e"] }, now);
        expect(await childMoney(saver.id)).toEqual([{ child_money: true }]);
        await svc.revert(OWNER_ID, marked.batchId, now);
        expect(await childMoney(saver.id)).toEqual([{ child_money: false }]);

        await ds.query(`UPDATE accounts SET child_money = true WHERE id = $1`, [saver.id]);
        const row = must(await account(saver.id));
        const removed = await stage(
          "acc-child-delete",
          [
            {
              ref: "d",
              kind: "account",
              action: "delete",
              targetId: row.id,
              version: etagFor(row.updatedAt),
            },
          ],
          now,
        );
        await svc.commit(
          OWNER_ID,
          removed.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          now,
        );
        expect(await childMoney(saver.id)).toEqual([]);
        await svc.revert(OWNER_ID, removed.batchId, now);
        expect(await childMoney(saver.id)).toEqual([{ child_money: true }]);
        // The answer about new money comes back with it.
        expect(await heldBefore(saver.id)).toBe(true);
      });

      it("never takes a balance or bank field in an edit", async () => {
        const now = new Date();
        const forbidden = [
          { balance: 5 },
          { externalAccountId: "x" },
          { currency: "USD" },
          { isCurrent: false },
        ];
        const ids: Array<string> = [];
        for (const _ of forbidden) {
          ids.push((await insertAccount(OWNER_ID)).id);
        }
        const staged = await stage(
          "acc-fields",
          forbidden.map((fields, i) => ({
            ref: `e${i}`,
            kind: "account",
            action: "edit",
            targetId: must(ids[i], "account id"),
            fields,
          })),
          now,
        );
        expect(staged.changeErrors.map((e) => [e.ref, e.code])).toEqual(
          forbidden.map((_, i) => [`e${i}`, "unknown_field"]),
        );
        for (const id of ids) {
          expect(must(await account(id))).toMatchObject({ name: "Easy saver", balance: 1000 });
        }
      });

      it("renames an account and puts the old name back as it was stored", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Easy saver" });
        const staged = await stage("acc-name", [edit("e", saver, { name: "  Rainy day " })], now);
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({
          title: "Easy saver",
          fields: [{ name: "name", before: "Easy saver", after: "Rainy day" }],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(must(await account(saver.id)).name).toBe("Rainy day");
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(must(await account(saver.id)).name).toBe("Easy saver");
      });

      it("keeps an encrypted name encrypted in the undo data of a rename", async () => {
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
        vi.stubEnv("NAME_ENCRYPTION_KEY", "e".repeat(40));
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Easy saver" });
        const stored = writeName("accounts", "name", saver.id, "Easy saver");
        await ds.query(`UPDATE accounts SET name = $2 WHERE id = $1`, [saver.id, stored]);
        const nameNow = async () => {
          const [row]: Array<{ name: string }> = await ds.query(
            `SELECT name FROM accounts WHERE id = $1`,
            [saver.id],
          );
          return must(row).name;
        };
        const encrypted = must(await account(saver.id));
        const staged = await stage(
          "acc-name-enc",
          [edit("e", encrypted, { name: "Rainy day" })],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(await nameNow()).toMatch(/^v1:/);
        const [batch]: Array<{ kept: string }> = await ds.query(
          `SELECT revert_data::text AS kept FROM import_batches WHERE id = $1`,
          [staged.batchId],
        );
        expect(must(batch).kept).toContain(stored);
        expect(must(batch).kept).not.toContain("Easy saver");
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await nameNow()).toBe(stored);
      });

      it("puts a joint account renamed as an ISA back to joint under its old name", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Ours" });
        await ds.query(
          `UPDATE accounts SET ownership = 'joint', share_percent = 40 WHERE id = $1`,
          [saver.id],
        );
        const joint = must(await account(saver.id));
        const staged = await stage(
          "acc-joint-isa",
          [edit("e", joint, { name: "Cash ISA", ownership: "sole" })],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(
          await ds.query(`SELECT name, ownership, share_percent FROM accounts WHERE id = $1`, [
            saver.id,
          ]),
        ).toEqual([{ name: "Ours", ownership: "joint", share_percent: 40 }]);
      });

      it("never says a guessed name is the saved one", async () => {
        const saver = await insertAccount(OWNER_ID, { name: "Easy saver" });
        const other = await insertAccount(OWNER_ID, { name: "Easy saver" });
        const staged = await stage(
          "acc-guess",
          [
            edit("right", saver, { name: "Easy saver" }),
            edit("wrong", other, { name: "Hard saver" }),
          ],
          new Date(),
        );
        expect(staged.changeErrors).toEqual([]);
      });

      it("puts a mortgage on a property with its dated rates, and undoes both", async () => {
        const now = new Date();
        const home = await insertAccount(OWNER_ID, { name: "Our home", type: "Property" });
        const loan = await insertAccount(OWNER_ID, {
          name: "Mortgage",
          type: "Mortgage",
          balance: -1000,
        });
        const ratePeriods = [
          { startDate: "2026-01-01", endDate: "2026-06-30", ratePct: 5.1 },
          { startDate: "2024-01-01", endDate: "2025-12-31", ratePct: 2.5 },
        ];
        const staged = await stage(
          "acc-link",
          [edit("e", loan, { linkedAccountId: home.id, ratePeriods, heldBefore: false })],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]?.fields.map((f) => [f.name, f.before, f.after])).toEqual([
          [
            "ratePeriods",
            null,
            "5.1% from 1 Jan 2026 to 30 Jun 2026; 2.5% from 1 Jan 2024 to 31 Dec 2025",
          ],
          ["linkedAccountId", null, "Our home"],
          ["heldBefore", true, false],
        ]);
        const terms = () =>
          ds.query(
            `SELECT linked_account_id, held_before, rate_periods FROM accounts WHERE id = $1`,
            [loan.id],
          );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(await terms()).toEqual([
          {
            linked_account_id: home.id,
            held_before: false,
            rate_periods: [ratePeriods[1], ratePeriods[0]],
          },
        ]);
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await terms()).toEqual([
          { linked_account_id: null, held_before: true, rate_periods: null },
        ]);
      });

      it("refuses a link to another person's property, and one the set deletes or closes", async () => {
        const now = new Date();
        const home = await insertAccount(OWNER_ID, { name: "Flat", type: "Property" });
        const theirs = await insertAccount(OTHER_ID, { name: "House", type: "Property" });
        const debt = { type: "Mortgage", balance: -1000 };
        const loan = await insertAccount(OWNER_ID, { name: "Mortgage", ...debt });
        const second = await insertAccount(OWNER_ID, { name: "Second", ...debt });
        const staged = await stage(
          "acc-link-refused",
          [
            edit("theirs", loan, { linkedAccountId: theirs.id }),
            edit("shut", home, { closed: true }),
            edit("link", second, { linkedAccountId: home.id }),
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "theirs", code: "invalid_fields" },
          { ref: "link", code: "deleted_in_set" },
        ]);
      });

      it("closes an account with its month and budget line, and undo puts each back", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Holiday" });
        await ds.query(`UPDATE accounts SET monthly_contribution = 50 WHERE id = $1`, [saver.id]);
        await insertDetail(
          OWNER_ID,
          saver.id,
          current.year,
          current.month,
          1000,
          "manual",
          londonDate(),
        );
        const [importedFrom]: Array<{ id: string }> = await ds.query(
          `INSERT INTO import_batches (id, user_id, idempotency_key, status, payload, counts,
             validation_errors, expires_at)
           VALUES (gen_random_uuid(), $1, 'earlier', 'committed', '{}', '{}', '{}', now())
           RETURNING id`,
          [OWNER_ID],
        );
        const earlier = must(importedFrom);
        await ds.query(`UPDATE account_details SET import_batch_id = $2 WHERE account_id = $1`, [
          saver.id,
          earlier.id,
        ]);
        const [line] = await ds.query<Array<{ id: string }>>(
          `INSERT INTO budget_entries (user_id, name, category, amount, link_kind, link_account_id)
           VALUES ($1, 'Holiday', 'savings', 0, 'savings', $2) RETURNING id`,
          [OWNER_ID, saver.id],
        );
        const state = async () => ({
          account: await ds.query(
            `SELECT balance::float, monthly_contribution::float AS monthly,
                    closed_on IS NOT NULL AS closed FROM accounts WHERE id = $1`,
            [saver.id],
          ),
          months: (await details(saver.id)).map((d) => [d.value, d.source]),
          line: await ds.query(
            `SELECT amount::float, link_kind, link_account_id FROM budget_entries WHERE id = $1`,
            [must(line).id],
          ),
        });
        const before = await state();
        const row = must(await account(saver.id));
        const staged = await stage("acc-close", [edit("e", row, { closed: true })], now);
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]?.fields.map((f) => [f.name, f.before, f.after])).toEqual([
          ["closed", false, true],
          ["balance", 1000, 0],
          ["monthlyContribution", 50, 0],
          ["budgetLineAmount", 50, 0],
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(await state()).toEqual({
          account: [{ balance: 0, monthly: 0, closed: true }],
          months: [[0, "manual"]],
          line: [{ amount: 0, link_kind: null, link_account_id: null }],
        });
        await ds.query(`DELETE FROM import_batches WHERE id = $1`, [earlier.id]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await state()).toEqual(before);
      });

      it("shows the person's share of what a joint account's budget line reads", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        await ds.query(
          `UPDATE accounts SET ownership = 'joint', share_percent = 50, monthly_contribution = 200
            WHERE id = $1`,
          [saver.id],
        );
        await ds.query(
          `INSERT INTO budget_entries (user_id, name, category, amount, link_kind, link_account_id)
           VALUES ($1, 'Ours', 'savings', 0, 'savings', $2)`,
          [OWNER_ID, saver.id],
        );
        const row = must(await account(saver.id));
        const staged = await stage("acc-close-joint", [edit("e", row, { closed: true })], now);
        const { changes } = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        // Half of the £200 a month.
        expect(changes[0]?.fields.find((f) => f.name === "budgetLineAmount")?.before).toBe(100);
      });

      it("leaves a plan cleared from the profile alone when a loan's own plan is sent again", async () => {
        const now = new Date();
        await ds.query(`INSERT INTO user_profiles (user_id, student_loan_plans) VALUES ($1, '')`, [
          OWNER_ID,
        ]);
        const loan = await insertAccount(OWNER_ID, { type: "Student Loan", balance: -9000 });
        await ds.query(`UPDATE accounts SET student_loan_plan = 'PLAN_2' WHERE id = $1`, [loan.id]);
        const row = must(await account(loan.id));
        const staged = await stage(
          "acc-plan-again",
          [edit("e", row, { studentLoanPlan: "PLAN_2" })],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(
          await ds.query(
            `SELECT student_loan_plans AS plans FROM user_profiles WHERE user_id = $1`,
            [OWNER_ID],
          ),
        ).toEqual([{ plans: "" }]);
      });

      it("puts back a budget line the same set took off the account it closes", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Holiday" });
        const [line]: Array<{ id: string; updated_at: Date }> = await ds.query(
          `INSERT INTO budget_entries (user_id, name, category, amount, link_kind, link_account_id)
           VALUES ($1, 'Holiday', 'savings', 0, 'savings', $2) RETURNING id, updated_at`,
          [OWNER_ID, saver.id],
        );
        const staged = await stage(
          "acc-close-unlink",
          [
            edit("e", saver, { closed: true }),
            {
              ref: "b",
              kind: "budget_entry",
              action: "edit",
              targetId: must(line).id,
              version: etagFor(must(line).updated_at),
              fields: { linkKind: null, amount: 80 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e", "b"] }, now);
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(
          await ds.query(
            `SELECT amount::float, link_kind, link_account_id FROM budget_entries WHERE id = $1`,
            [must(line).id],
          ),
        ).toEqual([{ amount: 0, link_kind: "savings", link_account_id: saver.id }]);
      });

      it("leaves a budget line made income since as the person made it", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const [line]: Array<{ id: string }> = await ds.query(
          `INSERT INTO budget_entries (user_id, name, category, amount, link_kind, link_account_id)
           VALUES ($1, 'Holiday', 'savings', 0, 'savings', $2) RETURNING id`,
          [OWNER_ID, saver.id],
        );
        const staged = await stage("acc-close-income", [edit("e", saver, { closed: true })], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        await ds.query(
          `UPDATE budget_entries SET category = 'income', is_income = true WHERE id = $1`,
          [must(line).id],
        );
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(
          await ds.query(`SELECT link_kind, link_account_id FROM budget_entries WHERE id = $1`, [
            must(line).id,
          ]),
        ).toEqual([{ link_kind: null, link_account_id: null }]);
      });

      it("takes back the £0 month a closing recorded where there was none", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const staged = await stage("acc-close-new", [edit("e", saver, { closed: true })], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(await values(saver.id)).toEqual([[current.month, 0]]);
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await values(saver.id)).toEqual([]);
        expect(must(await account(saver.id)).balance).toBe(1000);
      });

      it("opens a closed account again, takes no other change on it, and undoes the opening", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { balance: 0 });
        await ds.query(`UPDATE accounts SET closed_on = '2026-11-03' WHERE id = $1`, [saver.id]);
        const closedOn = async () => {
          const [found]: Array<{ day: string | null }> = await ds.query(
            `SELECT closed_on::text AS day FROM accounts WHERE id = $1`,
            [saver.id],
          );
          return found?.day;
        };
        const row = must(await account(saver.id));
        const refused = await stage(
          "acc-closed-edit",
          [
            edit("rate", row, { interestRate: 4 }),
            edit("both", row, { closed: false, name: "Again" }),
            edit("again", row, { closed: true }),
          ],
          now,
        );
        expect(refused.changeErrors).toEqual([
          { ref: "rate", code: "invalid_fields", field: "closed" },
          { ref: "both", code: "invalid_fields", field: "closed" },
          { ref: "again", code: "no_change" },
        ]);
        const staged = await stage("acc-reopen", [edit("e", row, { closed: false })], now);
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect(await closedOn()).toBeNull();
        await ds.query(
          `WITH home AS (INSERT INTO households DEFAULT VALUES RETURNING id)
           INSERT INTO household_shared_accounts (household_id, account_id, user_id)
           SELECT id, $1, $2 FROM home`,
          [saver.id, OWNER_ID],
        );
        await ds.query(
          `INSERT INTO budget_entries (user_id, name, category, amount, link_kind, link_account_id)
           VALUES ($1, 'Holiday', 'savings', 0, 'savings', $2)`,
          [OWNER_ID, saver.id],
        );
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await closedOn()).toBe("2026-11-03");
        // As its page's close leaves it: private, and read by no budget line.
        expect(
          await ds.query(`SELECT 1 FROM household_shared_accounts WHERE account_id = $1`, [
            saver.id,
          ]),
        ).toEqual([]);
        expect(
          await ds.query(`SELECT 1 FROM budget_entries WHERE link_account_id = $1`, [saver.id]),
        ).toEqual([]);
      });

      it("never says which guess at a hidden detail is the saved one", async () => {
        const card = await insertAccount(OWNER_ID, { type: "Credit Card", balance: -100 });
        await ds.query(`UPDATE accounts SET credit_limit = 4500 WHERE id = $1`, [card.id]);
        const row = must(await account(card.id));
        const guess = async (key: string, fields: Parameters<typeof edit>[2]) =>
          (await stage(key, [edit("e", row, fields)], new Date())).changeErrors;
        const beside = [{ ref: "e", code: "invalid_fields", field: "closed" }];
        expect(await guess("limit-right", { creditLimit: 4500, closed: false })).toEqual(beside);
        expect(await guess("limit-wrong", { creditLimit: 4000, closed: false })).toEqual(beside);
        expect(await guess("limit-alone", { creditLimit: 4500 })).toEqual([]);
      });

      it("never says a guessed name of an old joint ISA is the saved one", async () => {
        const isa = await insertAccount(OWNER_ID, { name: "Our ISA" });
        await ds.query(
          `UPDATE accounts SET ownership = 'joint', share_percent = 50 WHERE id = $1`,
          [isa.id],
        );
        const row = must(await account(isa.id));
        for (const name of ["Our ISA", "Their ISA"]) {
          const staged = await stage(
            `isa-${name.slice(0, 3)}-guess`,
            [edit("e", row, { name })],
            new Date(),
          );
          expect(staged.changeErrors, name).toEqual([
            { ref: "e", code: "invalid_fields", field: "ownership" },
          ]);
        }
      });

      it("keeps the name and the closing of a bank-connected account to the bank", async () => {
        const named = await insertAccount(OWNER_ID, { connected: true });
        const shut = await insertAccount(OWNER_ID, { connected: true });
        const staged = await stage(
          "acc-bank-name",
          [edit("name", named, { name: "Easy saver" }), edit("shut", shut, { closed: true })],
          new Date(),
        );
        expect(staged.changeErrors).toEqual([
          { ref: "name", code: "bank_connected", field: "name" },
          { ref: "shut", code: "bank_connected", field: "closed" },
        ]);
      });

      it("refuses a balance on an account the set closes", async () => {
        const saver = await insertAccount(OWNER_ID);
        const month = await insertDetail(OWNER_ID, saver.id, 2026, 9, 900);
        const staged = await stage(
          "acc-close-balance",
          [
            edit("shut", must(await account(saver.id)), { closed: true }),
            balanceEdit("b", month, 950),
          ],
          new Date(),
        );
        expect(staged.changeErrors).toEqual([{ ref: "b", code: "deleted_in_set" }]);
      });

      it("refuses a property or mortgage type change and a student loan with no plan", async () => {
        const now = new Date();
        const home = await insertAccount(OWNER_ID, { type: "Property", balance: 300_000 });
        const card = await insertAccount(OWNER_ID, { type: "Credit Card", balance: -200 });
        const staged = await stage(
          "acc-types",
          [
            {
              ref: "p",
              kind: "account",
              action: "edit",
              targetId: home.id,
              fields: { type: "Saving" },
            },
            {
              ref: "s",
              kind: "account",
              action: "edit",
              targetId: card.id,
              fields: { type: "Student Loan" },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "p", code: "home_pair_type", field: "type" },
          { ref: "s", code: "invalid_fields", field: "studentLoanPlan" },
        ]);
      });

      it("refuses to stage, show as ready or delete a bank-connected account", async () => {
        const now = new Date();
        const bank = await insertAccount(OWNER_ID, { connected: true });
        const staged = await stage(
          "acc-connected",
          [{ ref: "d", kind: "account", action: "delete", targetId: bank.id }],
          now,
        );
        expect(staged.changeErrors).toEqual([{ ref: "d", code: "bank_connected" }]);

        // Connected after staging: review blocks it and commit refuses it, writing nothing.
        const manual = await insertAccount(OWNER_ID);
        const later = await stage(
          "acc-connected-later",
          [{ ref: "d", kind: "account", action: "delete", targetId: manual.id }],
          now,
        );
        expect(later.changeErrors).toEqual([]);
        const [c]: Array<{ id: string }> = await ds.query(
          `INSERT INTO bank_connections (user_id, institution_id) VALUES ($1, 'later-bank') RETURNING id`,
          [OWNER_ID],
        );
        await ds.query(`UPDATE accounts SET connection_id = $2 WHERE id = $1`, [
          manual.id,
          must(c, "connection").id,
        ]);
        const preview = await svc.preview(OWNER_ID, later.batchId, {}, now);
        expect(preview.changes.map((x) => [x.status, x.code])).toEqual([
          ["blocked", "bank_connected"],
        ]);
        const error = await caught(
          svc.commit(
            OWNER_ID,
            later.batchId,
            { version: 1, rows: ["d"], confirmDeletes: true },
            now,
          ),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          code: "import_conflict",
          conflicts: [{ ref: "d", code: "bank_connected" }],
        });
        expect(await account(manual.id)).toBeDefined();
      });

      it("refuses to delete a property while a mortgage is on it", async () => {
        const now = new Date();
        const home = await insertAccount(OWNER_ID, { type: "Property", balance: 300_000 });
        await insertAccount(OWNER_ID, {
          type: "Mortgage",
          balance: -200_000,
          linkedAccountId: home.id,
        });
        const staged = await stage(
          "acc-home",
          [{ ref: "d", kind: "account", action: "delete", targetId: home.id }],
          now,
        );
        expect(staged.changeErrors).toEqual([{ ref: "d", code: "has_mortgage" }]);
      });

      it("deletes an account with its history and goals, and undo restores all of it", async () => {
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
        vi.stubEnv("NAME_ENCRYPTION_KEY", "e".repeat(40));
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Rainy day" });
        const d1 = await insertDetail(OWNER_ID, saver.id, 2026, 1, 800);
        const d2 = await insertDetail(OWNER_ID, saver.id, 2026, 2, 900, "connected");
        const goal = await insertGoal(OWNER_ID, saver.id, 5000);
        // Encrypt the name and label in place, as the subscriber writes them.
        await ds.query(`UPDATE accounts SET name = $2 WHERE id = $1`, [
          saver.id,
          writeName("accounts", "name", saver.id, "Rainy day"),
        ]);
        await ds.query(`UPDATE account_goals SET label = $2 WHERE id = $1`, [
          goal.id,
          writeName("account_goals", "label", goal.id, "Holiday"),
        ]);
        const storedName: Array<{ name: string }> = await ds.query(
          `SELECT name FROM accounts WHERE id = $1`,
          [saver.id],
        );
        expect(must(storedName[0]).name).toMatch(/^v1:/);
        const [budget]: Array<{ id: string }> = await ds.query(
          `INSERT INTO budget_entries (user_id, category, name, amount, link_kind, link_account_id)
           VALUES ($1, 'savings', 'To saver', 0, 'savings', $2) RETURNING id`,
          [OWNER_ID, saver.id],
        );
        const [tax]: Array<{ id: string }> = await ds.query(
          `INSERT INTO tax_records (user_id, type, source, category, name, amount, frequency, date, account_id)
           VALUES ($1, 'income', 'savings', 'savings_interest', 'Interest', 12, 'one-off', '2026-05-10', $2)
           RETURNING id`,
          [OWNER_ID, saver.id],
        );
        const before = must(await account(saver.id));

        const staged = await stage(
          "acc-delete",
          [
            {
              ref: "d",
              kind: "account",
              action: "delete",
              targetId: saver.id,
              version: etagFor(before.updatedAt),
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({ status: "ready", title: "Rainy day" });
        expect(
          Object.fromEntries((preview.changes[0]?.fields ?? []).map((f) => [f.name, f.before])),
        ).toMatchObject({ historyMonths: 2, goalCount: 1 });

        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          now,
        );
        expect(await account(saver.id)).toBeUndefined();
        expect(await details(saver.id)).toEqual([]);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        const restored = must(await account(saver.id));
        expect(restored.createdAt).toEqual(before.createdAt);
        expect(restored.connectionId).toBeNull();
        const loaded = await ds.getRepository("Account").findOneByOrFail({ id: saver.id });
        expect(loaded.name).toBe("Rainy day");
        expect(
          (await details(saver.id)).map((d) => [d.id, d.year, d.month, d.value, d.source]),
        ).toEqual([
          [d1.id, 2026, 1, 800, "manual"],
          [d2.id, 2026, 2, 900, "connected"],
        ]);
        const [g] = await goals(saver.id);
        expect(g).toMatchObject({ id: goal.id, targetAmount: 5000, targetDate: "2027-06-30" });
        expect(must(g).createdAt).toEqual(goal.createdAt);
        const loadedGoal = await ds.getRepository("AccountGoal").findOneByOrFail({ id: goal.id });
        expect(loadedGoal.label).toBe("Holiday");
        const links: Array<{ b: string | null; t: string | null }> = await ds.query(
          `SELECT (SELECT link_account_id FROM budget_entries WHERE id = $1) AS b,
                  (SELECT account_id FROM tax_records WHERE id = $2) AS t`,
          [must(budget).id, must(tax).id],
        );
        expect(links).toEqual([{ b: saver.id, t: saver.id }]);
      });

      it("allows the account delete undo until the last millisecond of day 30", async () => {
        const committedAt = new Date();
        const one = async (key: string) => {
          const a = await insertAccount(OWNER_ID, { name: `Saver ${key}` });
          const staged = await stage(
            `acc-day30-${key}`,
            [{ ref: "d", kind: "account", action: "delete", targetId: a.id }],
            committedAt,
          );
          await svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["d"], confirmDeletes: true },
            committedAt,
          );
          return { batchId: staged.batchId, id: a.id };
        };
        const inside = await one("inside");
        const edge = await one("edge");
        await expect(
          svc.revert(OWNER_ID, inside.batchId, new Date(committedAt.getTime() + 30 * DAY - 1)),
        ).resolves.toMatchObject({ revert: { restored: 1 } });
        await expect(
          svc.revert(OWNER_ID, edge.batchId, new Date(committedAt.getTime() + 30 * DAY)),
        ).rejects.toThrow(ConflictException);
        expect(await account(inside.id)).toBeDefined();
        expect(await account(edge.id)).toBeUndefined();
      });

      it("keeps a deleted account when its id is back by undo time", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const staged = await stage(
          "acc-kept",
          [{ ref: "d", kind: "account", action: "delete", targetId: saver.id }],
          now,
        );
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          now,
        );
        await ds.query(
          `INSERT INTO accounts (id, user_id, name, type, balance, currency)
           VALUES ($1, $2, 'Someone new', 'Current', 1, 'GBP')`,
          [saver.id, OTHER_ID],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(must(await account(saver.id)).name).toBe("Someone new");
      });

      it("commits a type change and a balance edit of the same account together, and undoes both", async () => {
        const now = new Date();
        const loan = await insertAccount(OWNER_ID, { type: "Loan", balance: -1000 });
        const jan = await insertDetail(OWNER_ID, loan.id, 2026, 1, -1000);
        const staged = await stage(
          "acc-type-and-balance",
          [
            {
              ref: "t",
              kind: "account",
              action: "edit",
              targetId: loan.id,
              version: etagFor(loan.updatedAt),
              fields: { type: "Saving" },
            },
            {
              ref: "b",
              kind: "balance",
              action: "edit",
              targetId: String(jan.id),
              version: etagFor(jan.updatedAt),
              fields: { value: 900 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t", "b"] }, now);
        expect(must(await account(loan.id))).toMatchObject({ type: "Saving", balance: 900 });
        expect((await details(loan.id)).map((d) => [d.id, d.value])).toEqual([[jan.id, 900]]);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
        expect(must(await account(loan.id))).toMatchObject({ type: "Loan", balance: -1000 });
        expect((await details(loan.id)).map((d) => [d.id, d.value])).toEqual([[jan.id, -1000]]);
      });

      it("undoes the student loan plan an edit wrote to the profile, unless it changed since", async () => {
        const now = new Date();
        const profilePlans = async (): Promise<string | null> => {
          const rows: Array<{ p: string | null }> = await ds.query(
            `SELECT student_loan_plans AS p FROM user_profiles WHERE user_id = $1`,
            [OWNER_ID],
          );
          return must(rows[0], "profile").p;
        };
        await ds.query(
          `INSERT INTO user_profiles (user_id, student_loan_plans) VALUES ($1, NULL)`,
          [OWNER_ID],
        );
        const edit = async (key: string) => {
          const loan = await insertAccount(OWNER_ID, { type: "Loan", balance: -1000 });
          const staged = await stage(
            key,
            [
              {
                ref: "e",
                kind: "account",
                action: "edit",
                targetId: loan.id,
                version: etagFor(loan.updatedAt),
                fields: { type: "Student Loan", studentLoanPlan: "PLAN_2" },
              },
            ],
            now,
          );
          expect(staged.changeErrors).toEqual([]);
          await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
          expect(await profilePlans()).toBe("PLAN_2");
          return { batchId: staged.batchId, id: loan.id };
        };

        const first = await edit("acc-plan");
        const reverted = await svc.revert(OWNER_ID, first.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(must(await account(first.id)).type).toBe("Loan");
        expect(await profilePlans()).toBeNull();

        // A plan the user saved on the profile since the commit is theirs: the undo keeps it.
        const second = await edit("acc-plan-changed");
        await ds.query(
          `UPDATE user_profiles SET student_loan_plans = 'PLAN_1' WHERE user_id = $1`,
          [OWNER_ID],
        );
        await svc.revert(OWNER_ID, second.batchId, now);
        expect(must(await account(second.id)).type).toBe("Loan");
        expect(await profilePlans()).toBe("PLAN_1");
      });

      it("keeps a deleted account whose goals no longer fit under the goal cap", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Goals saver" });
        await insertGoal(OWNER_ID, saver.id, 100);
        await insertGoal(OWNER_ID, saver.id, 200);
        const staged = await stage(
          "acc-goal-cap",
          [{ ref: "d", kind: "account", action: "delete", targetId: saver.id }],
          now,
        );
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          now,
        );
        // Goals set on other accounts since leave room for one of the two only.
        const holders: Array<string> = [];
        for (let i = 0; i < 5; i++) {
          holders.push((await insertAccount(OWNER_ID, { name: `Holder ${i}` })).id);
        }
        await ds.query(
          `INSERT INTO account_goals (user_id, account_id, target_amount)
           SELECT $1, ($2::uuid[])[1 + (n % 5)], n FROM generate_series(1, $3::int) AS n`,
          [OWNER_ID, holders, MAX_GOALS_PER_USER - 1],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(await account(saver.id)).toBeUndefined();
        const count: Array<{ n: number }> = await ds.query(
          `SELECT count(*)::int AS n FROM account_goals WHERE user_id = $1`,
          [OWNER_ID],
        );
        expect(must(count[0]).n).toBe(MAX_GOALS_PER_USER - 1);
      });

      it("refuses a balance or goal change on an account deleted in the same set", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const staged = await stage(
          "acc-in-set",
          [
            { ref: "d", kind: "account", action: "delete", targetId: saver.id },
            {
              ref: "b",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-03", value: 10 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          expect.objectContaining({ ref: "b", code: "deleted_in_set" }),
        ]);
      });
    });

    describe("balance", () => {
      it("adds, edits and deletes month-end balances, and undoes each", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { balance: 900 });
        const jan = await insertDetail(OWNER_ID, saver.id, 2026, 1, 800);
        const feb = await insertDetail(OWNER_ID, saver.id, 2026, 2, 900);
        const staged = await stage(
          "bal-mixed",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-03", value: 950 },
            },
            {
              ref: "e",
              kind: "balance",
              action: "edit",
              targetId: String(jan.id),
              version: etagFor(jan.updatedAt),
              fields: { value: 810 },
            },
            { ref: "d", kind: "balance", action: "delete", targetId: String(feb.id) },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["a", "e", "d"], confirmDeletes: true },
          now,
        );
        expect((await details(saver.id)).map((d) => [d.month, d.value, d.source])).toEqual([
          [1, 810, "manual"],
          [3, 950, "manual"],
        ]);
        // The account's balance follows its newest month, as the History page keeps it.
        expect(must(await account(saver.id)).balance).toBe(950);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 1, kept: 0 });
        expect((await details(saver.id)).map((d) => [d.id, d.month, d.value])).toEqual([
          [jan.id, 1, 800],
          [feb.id, 2, 900],
        ]);
        expect(must(await account(saver.id)).balance).toBe(900);
      });

      it("undoes an add on an account with no other month back to the balance it had", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { balance: 1000 });
        const staged = await stage(
          "bal-first",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-03", value: 950 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
        expect(must(await account(saver.id)).balance).toBe(950);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 1, kept: 0 });
        expect(await details(saver.id)).toEqual([]);
        expect(must(await account(saver.id)).balance).toBe(1000);
      });

      it("refuses an add for a month that already has a balance", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        await insertDetail(OWNER_ID, saver.id, 2026, 1, 800);
        const staged = await stage(
          "bal-recorded",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-01", value: 1 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([{ ref: "a", code: "month_recorded", field: "month" }]);
      });

      it("edits a bank-connected account's current month as a manual override, but never deletes it", async () => {
        const now = new Date();
        const bank = await insertAccount(OWNER_ID, { connected: true });
        // This month's value as the sync records it: dated today, on the London calendar.
        const thisMonth = await insertDetail(
          OWNER_ID,
          bank.id,
          current.year,
          current.month,
          800,
          "connected",
          londonDate(now),
        );
        const refused = await stage(
          "bal-connected-delete",
          [{ ref: "d", kind: "balance", action: "delete", targetId: String(thisMonth.id) }],
          now,
        );
        expect(refused.changeErrors).toEqual([{ ref: "d", code: "bank_connected" }]);
        const staged = await stage(
          "bal-connected-edit",
          [
            {
              ref: "e",
              kind: "balance",
              action: "edit",
              targetId: String(thisMonth.id),
              fields: { value: 750 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        // The month stays as it is: shown on both sides, never as "not set" before.
        expect(preview.changes[0]?.fields.map((f) => [f.name, f.before, f.after])).toEqual([
          ["month", currentLabel, currentLabel],
          ["bankBalance", 800, 750],
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, now);
        expect((await details(bank.id)).map((d) => [d.value, d.source])).toEqual([[750, "manual"]]);
        // The undo puts the bank's figure back as it was, so later syncs update it again.
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect((await details(bank.id)).map((d) => [d.value, d.source])).toEqual([
          [800, "connected"],
        ]);
      });

      it("adds a bank-connected account's current month when it has none", async () => {
        const now = new Date();
        const bank = await insertAccount(OWNER_ID, { connected: true });
        const staged = await stage(
          "bal-connected-add-now",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: bank.id, month: currentKey, value: 640 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
        expect((await details(bank.id)).map((d) => [d.month, d.value])).toEqual([
          [current.month, 640],
        ]);
      });

      it("refuses to add or edit a past month of a bank-connected account at staging", async () => {
        const now = new Date();
        const bank = await insertAccount(OWNER_ID, { connected: true });
        const jan = await insertDetail(OWNER_ID, bank.id, 2026, 1, 800, "connected");
        const staged = await stage(
          "bal-connected-past",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: bank.id, month: "2026-02", value: 810 },
            },
            {
              ref: "e",
              kind: "balance",
              action: "edit",
              targetId: String(jan.id),
              version: etagFor(jan.updatedAt),
              fields: { value: 750 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "a", code: "bank_month_locked", field: "month" },
          { ref: "e", code: "bank_month_locked" },
        ]);
        expect((await details(bank.id)).map((d) => [d.month, d.value, d.source])).toEqual([
          [1, 800, "connected"],
        ]);
      });

      it("adds and edits the months before the bank's first one, through review and commit", async () => {
        const now = new Date();
        const bank = await insertAccount(OWNER_ID, { connected: true });
        const jan = await insertDetail(OWNER_ID, bank.id, 2026, 1, 800);
        await insertDetail(OWNER_ID, bank.id, 2026, 3, 900, "connected");
        const staged = await stage(
          "bal-before-bank",
          [
            {
              ref: "feb",
              kind: "balance",
              action: "add",
              fields: { accountId: bank.id, month: "2026-02", value: 810 },
            },
            {
              ref: "jan",
              kind: "balance",
              action: "edit",
              targetId: String(jan.id),
              version: etagFor(jan.updatedAt),
              fields: { value: 750 },
            },
            {
              ref: "apr",
              kind: "balance",
              action: "add",
              fields: { accountId: bank.id, month: "2026-04", value: 1 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "apr", code: "bank_month_locked", field: "month" },
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["feb", "jan"] }, now);
        expect((await details(bank.id)).map((d) => [d.month, d.value, d.source])).toEqual([
          [1, 750, "manual"],
          [2, 810, "manual"],
          [3, 900, "connected"],
        ]);
      });

      it("blocks a past-month add or edit at review and commit once the account is connected", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const jan = await insertDetail(OWNER_ID, saver.id, 2026, 1, 800);
        const staged = await stage(
          "bal-connected-later",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-02", value: 810 },
            },
            {
              ref: "e",
              kind: "balance",
              action: "edit",
              targetId: String(jan.id),
              fields: { value: 750 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const [c]: Array<{ id: string }> = await ds.query(
          `INSERT INTO bank_connections (user_id, institution_id) VALUES ($1, 'later-bank') RETURNING id`,
          [OWNER_ID],
        );
        // The balances themselves do not change: only the rule refuses them now. The bank recorded
        // January, so January and every later past month are the bank's.
        await ds.query(`UPDATE accounts SET connection_id = $2 WHERE id = $1`, [
          saver.id,
          must(c, "connection").id,
        ]);
        await ds.query(`UPDATE account_details SET source = 'connected' WHERE id = $1`, [jan.id]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((row) => [row.ref, row.status, row.code])).toEqual([
          ["a", "conflict", "bank_month_locked"],
          ["e", "conflict", "bank_month_locked"],
        ]);
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a", "e"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          code: "import_conflict",
          conflicts: [
            { ref: "a", code: "bank_month_locked" },
            { ref: "e", code: "bank_month_locked" },
          ],
        });
        expect((await details(saver.id)).map((d) => [d.month, d.value])).toEqual([[1, 800]]);
      });

      it("refuses a past-month write under the account's lock when the account is connected", async () => {
        const bank = await insertAccount(OWNER_ID, { connected: true });
        const jan = await insertDetail(OWNER_ID, bank.id, 2026, 1, 800, "connected");
        // The writes themselves, past every earlier check: a connection that appears after the
        // commit's check is still seen here, under the account's row lock.
        const add = await caught(
          ds.transaction((em) =>
            balanceHandler.applyAdd(em, OWNER_ID, {
              accountId: bank.id,
              month: "2026-02",
              value: 810,
            }),
          ),
          ConflictException,
        );
        expect(changeRefusalOf(add)).toBe("bank_month_locked");
        const edit = await caught(
          ds.transaction((em) =>
            balanceHandler.applyEdit(em, OWNER_ID, String(jan.id), { value: 750 }, jan.updatedAt),
          ),
          ConflictException,
        );
        expect(changeRefusalOf(edit)).toBe("bank_month_locked");
        expect((await details(bank.id)).map((d) => [d.month, d.value, d.source])).toEqual([
          [1, 800, "connected"],
        ]);
      });
    });

    describe("savings_goal", () => {
      it("adds a goal by its name alone, renames one, and puts the old name back, encrypted throughout", async () => {
        vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
        vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
        vi.stubEnv("NAME_ENCRYPTION_KEY", "e".repeat(40));
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { name: "Saver" });
        const goal = await insertGoal(OWNER_ID, saver.id, 5000);
        const stored = writeName("account_goals", "label", goal.id, "Holiday");
        await ds.query(
          `UPDATE account_goals SET label = $2, target_amount = NULL, target_date = NULL WHERE id = $1`,
          [goal.id, stored],
        );
        const staged = await stage(
          "goal-names",
          [
            {
              ref: "a",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: saver.id, label: "New boiler" },
            },
            {
              ref: "e",
              kind: "savings_goal",
              action: "edit",
              targetId: goal.id,
              version: etagFor(goal.updatedAt),
              fields: { label: null, targetAmount: 900 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes).toMatchObject([
          {
            status: "ready",
            title: "New boiler",
            fields: [{ name: "label", before: null, after: "New boiler", format: "text" }],
          },
          {
            status: "ready",
            title: "Holiday",
            fields: [
              { name: "label", before: "Holiday", after: null, format: "text" },
              { name: "targetAmount", before: null, after: 900, format: "money" },
            ],
          },
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a", "e"] }, now);
        const labels = async () =>
          (await goals(saver.id)).map((row) => [
            row.targetAmount,
            row.label === null ? null : readName("account_goals", "label", row.id, row.label),
          ]);
        expect(await labels()).toEqual([
          [900, null],
          [null, "New boiler"],
        ]);
        expect((await goals(saver.id))[1]?.label).toMatch(/^v1:/);
        const [batch]: Array<{ kept: string }> = await ds.query(
          `SELECT revert_data::text AS kept FROM import_batches WHERE id = $1`,
          [staged.batchId],
        );
        expect(must(batch).kept).toContain(stored);
        expect(must(batch).kept).not.toContain("Holiday");
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await labels()).toEqual([[null, "Holiday"]]);
      });

      it("answers a guess at a goal's saved name like any other change", async () => {
        const saver = await insertAccount(OWNER_ID, { name: "Saver" });
        const goal = await insertGoal(OWNER_ID, saver.id, 5000);
        const guess = (ref: string, label: string) => ({
          ref,
          kind: "savings_goal" as const,
          action: "edit" as const,
          targetId: goal.id,
          version: etagFor(goal.updatedAt),
          fields: { label },
        });
        for (const label of ["Holiday", "Car"]) {
          const staged = await stage(`goal-guess-${label}`, [guess("g", label)], new Date());
          expect(staged.changeErrors).toEqual([]);
        }
      });

      it("adds, edits and deletes goals, and undo restores a deleted goal's id and label", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const goal = await insertGoal(OWNER_ID, saver.id, 5000);
        const other = await insertGoal(OWNER_ID, saver.id, 800);
        const staged = await stage(
          "goal-mixed",
          [
            {
              ref: "a",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: saver.id, targetAmount: 1200, targetDate: "2027-01-31" },
            },
            {
              ref: "e",
              kind: "savings_goal",
              action: "edit",
              targetId: goal.id,
              version: etagFor(goal.updatedAt),
              fields: { targetAmount: 6000 },
            },
            { ref: "d", kind: "savings_goal", action: "delete", targetId: other.id },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["a", "e", "d"], confirmDeletes: true },
          now,
        );
        expect((await goals(saver.id)).map((g) => [g.targetAmount, g.label])).toEqual([
          [6000, "Holiday"],
          [1200, null],
        ]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 1, kept: 0 });
        const back = await goals(saver.id);
        expect(back.map((g) => [g.id, g.targetAmount, g.label])).toEqual([
          [goal.id, 5000, "Holiday"],
          [other.id, 800, "Holiday"],
        ]);
        expect(must(back[1]).createdAt).toEqual(other.createdAt);
      });
    });

    describe("review fixes", () => {
      it("refuses a bank-connected account's type change at staging, review, commit and under the lock", async () => {
        const now = new Date();
        const bank = await insertAccount(OWNER_ID, { type: "Current", connected: true });
        const card = await insertAccount(OWNER_ID, {
          type: "Credit Card",
          balance: -200,
          connected: true,
        });
        const staged = await stage(
          "bank-type",
          [
            edit("t", bank, { type: "Credit Card" }),
            // Details the bank never sends stay the user's to change, as the account form allows.
            edit("r", card, { interestRate: 19.9, creditLimit: 2000 }),
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([{ ref: "t", code: "bank_connected", field: "type" }]);

        // Connected after staging: review flags it and the commit refuses it.
        const manual = await insertAccount(OWNER_ID, { type: "Current", balance: 300 });
        const later = await stage("bank-type-later", [edit("t", manual, { type: "Saving" })], now);
        expect(later.changeErrors).toEqual([]);
        const [c]: Array<{ id: string }> = await ds.query(
          `INSERT INTO bank_connections (user_id, institution_id) VALUES ($1, 'later-type') RETURNING id`,
          [OWNER_ID],
        );
        // Straight to the column, so the account's version (the change's claim) stays.
        await ds.query(`UPDATE accounts SET connection_id = $2 WHERE id = $1`, [
          manual.id,
          must(c, "connection").id,
        ]);
        const preview = await svc.preview(OWNER_ID, later.batchId, {}, now);
        expect(preview.changes.map((x) => [x.status, x.code])).toEqual([
          ["conflict", "bank_connected"],
        ]);
        const error = await caught(
          svc.commit(OWNER_ID, later.batchId, { version: 1, rows: ["t"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          conflicts: [{ ref: "t", code: "bank_connected" }],
        });
        // The write itself, past every earlier check, under the account's row lock.
        const fresh = must(await account(manual.id));
        const locked = await caught(
          ds.transaction((em) =>
            accountHandler.applyEdit(em, OWNER_ID, manual.id, { type: "Saving" }, fresh.updatedAt),
          ),
          ConflictException,
        );
        expect(changeRefusalOf(locked)).toBe("bank_connected");
        expect(must(await account(manual.id)).type).toBe("Current");
        // Any other detail still saves under the lock.
        await ds.transaction((em) =>
          accountHandler.applyEdit(em, OWNER_ID, manual.id, { interestRate: 2 }, fresh.updatedAt),
        );
        expect(must(await account(manual.id)).interestRate).toBe(2);
      });

      it("undoes a type change to a debt with every month's sign and the balance as they were", async () => {
        const now = new Date();
        // A current account in credit in January and overdrawn in February, balance 300.
        const current = await insertAccount(OWNER_ID, { type: "Current", balance: 300 });
        await insertDetail(OWNER_ID, current.id, 2026, 1, 500);
        await insertDetail(OWNER_ID, current.id, 2026, 2, -200);
        const staged = await stage("type-debt", [edit("t", current, { type: "Credit Card" })], now);
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t"] }, now);
        // A credit card stores every amount negative: 500 -> -500, 300 -> -300.
        expect(await values(current.id)).toEqual([
          [1, -500],
          [2, -200],
        ]);
        expect(must(await account(current.id)).balance).toBe(-300);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        // Back exactly: January in credit again, February overdrawn, balance 300.
        expect(must(await account(current.id))).toMatchObject({ type: "Current", balance: 300 });
        expect(await values(current.id)).toEqual([
          [1, 500],
          [2, -200],
        ]);
      });

      it("an agent cannot turn an account into a mortgage while that area is off", async () => {
        const now = new Date();
        const loan = await insertAccount(OWNER_ID, { type: "Loan", balance: -1000 });
        const become = [edit("t", loan, { type: "Mortgage" })];
        const staged = await stage("type-mortgage-on", become, now);
        await ds.query(`INSERT INTO feature_states (key, state) VALUES ('mortgage', 'off')`);
        expect((await stage("type-mortgage-off", become, now)).changeErrors).toEqual([
          { ref: "t", code: "invalid_fields" },
        ]);
        // Staged before the area closed: still refused when it is saved.
        await expect(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t"] }, now),
        ).rejects.toThrow();
        expect(must(await account(loan.id)).type).toBe("Loan");
      });

      it("undoes Saving to Loan exactly, keeping a month changed since", async () => {
        const now = new Date();
        // A saver overdrawn by 50 in January (an asset may be), 700 in February and March.
        const saver = await insertAccount(OWNER_ID, { type: "Saving", balance: 700 });
        await insertDetail(OWNER_ID, saver.id, 2026, 1, -50);
        await insertDetail(OWNER_ID, saver.id, 2026, 2, 700);
        await insertDetail(OWNER_ID, saver.id, 2026, 3, 700);
        const staged = await stage("type-loan", [edit("t", saver, { type: "Loan" })], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t"] }, now);
        expect(await values(saver.id)).toEqual([
          [1, -50],
          [2, -700],
          [3, -700],
        ]);
        // The user corrects March on the loan since (a newer version): theirs, so it stays.
        await ds.query(
          `UPDATE account_details SET value = -650, updated_at = now() + interval '1 second'
            WHERE account_id = $1 AND month = 3`,
          [saver.id],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        // January -50 again (a plain re-sign would give +50), February 700; March is the
        // user's -650, re-signed with the account back to a saver: 650.
        expect(await values(saver.id)).toEqual([
          [1, -50],
          [2, 700],
          [3, 650],
        ]);
        expect(must(await account(saver.id))).toMatchObject({ type: "Saving", balance: 700 });
      });

      it("undoes a type change without saving again the months it left, so an earlier batch's undo still applies", async () => {
        const now = new Date();
        // A saver overdrawn by 50 in January, 700 in February.
        const saver = await insertAccount(OWNER_ID, { type: "Saving", balance: 700 });
        const jan = await insertDetail(OWNER_ID, saver.id, 2026, 1, -50);
        await insertDetail(OWNER_ID, saver.id, 2026, 2, 700);
        // Batch A: January -50 -> -60.
        const a = await stage("l1-batch-a", [balanceEdit("b", jan, -60)], now);
        await svc.commit(OWNER_ID, a.batchId, { version: 1, rows: ["b"] }, now);
        const janAfterA = must((await details(saver.id)).find((d) => d.month === 1));
        // Batch B: Saving -> Loan re-signs February only (January is already negative).
        const b = await stage(
          "l1-batch-b",
          [edit("t", must(await account(saver.id)), { type: "Loan" })],
          now,
        );
        expect(b.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, b.batchId, { version: 1, rows: ["t"] }, now);
        expect(await values(saver.id)).toEqual([
          [1, -60],
          [2, -700],
        ]);
        expect(await svc.revert(OWNER_ID, b.batchId, now)).toMatchObject({
          revert: { restored: 1, removed: 0, kept: 0 },
        });
        // B's undo left January as A wrote it, version and all.
        const janAfterB = must((await details(saver.id)).find((d) => d.month === 1));
        expect(janAfterB.updatedAt.getTime()).toBe(janAfterA.updatedAt.getTime());
        // So A's undo still finds January as A left it, and puts -50 back.
        expect(await svc.revert(OWNER_ID, a.batchId, now)).toMatchObject({
          revert: { restored: 1, removed: 0, kept: 0 },
        });
        expect(await values(saver.id)).toEqual([
          [1, -50],
          [2, 700],
        ]);
      });

      it("undoes a type change with a balance edit of the same month (P10)", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { type: "Saving", balance: 700 });
        await insertDetail(OWNER_ID, saver.id, 2026, 1, 500);
        const feb = await insertDetail(OWNER_ID, saver.id, 2026, 2, 700);
        const staged = await stage(
          "p10-type-and-month",
          [edit("t", saver, { type: "Loan" }), balanceEdit("b", feb, 650)],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t", "b"] }, now);
        expect(await values(saver.id)).toEqual([
          [1, -500],
          [2, -650],
        ]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
        expect(await values(saver.id)).toEqual([
          [1, 500],
          [2, 700],
        ]);
        expect(must(await account(saver.id))).toMatchObject({ type: "Saving", balance: 700 });
      });

      it("keeps a balance undo cleanly when the account was changed since (P11)", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { type: "Saving", balance: 500 });
        const jan = await insertDetail(OWNER_ID, saver.id, 2026, 1, 500);
        const staged = await stage(
          "p11-account-changed",
          [edit("t", saver, { type: "Loan" }), balanceEdit("b", jan, 400)],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t", "b"] }, now);
        // The user edits the account since: its undo is kept; the balance undo puts back the
        // value as the commit's write found it (-500 on the loan), not the staged 500.
        await ds.query(
          `UPDATE accounts SET interest_rate = 3, updated_at = now() + interval '1 second' WHERE id = $1`,
          [saver.id],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 1 });
        expect(await values(saver.id)).toEqual([[1, -500]]);
      });

      it("keeps a balance undo whose value the account's type would now refuse", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { type: "Saving", balance: 600 });
        const jan = await insertDetail(OWNER_ID, saver.id, 2026, 1, 500);
        // February is newer, so the balance follows it and only the deferred month check sees
        // January's sign.
        await insertDetail(OWNER_ID, saver.id, 2026, 2, 600);
        const staged = await stage("sign-kept-on-loan", [balanceEdit("b", jan, 400)], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["b"] }, now);
        // The account became a loan since, its month re-signed without a new version: putting
        // 500 back on a loan would break the sign rule at commit, so the undo keeps the month.
        await ds.query(`UPDATE account_details SET value = -abs(value) WHERE account_id = $1`, [
          saver.id,
        ]);
        await ds.query(`UPDATE accounts SET type = 'Loan', balance = -600 WHERE id = $1`, [
          saver.id,
        ]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(await values(saver.id)).toEqual([
          [1, -400],
          [2, -600],
        ]);
      });

      it("never writes a student loan's plan back to the profile when the edit left it", async () => {
        const now = new Date();
        await ds.query(
          `INSERT INTO user_profiles (user_id, student_loan_plans) VALUES ($1, 'PLAN_2')`,
          [OWNER_ID],
        );
        const loan = await insertAccount(OWNER_ID, { type: "Student Loan", balance: -9000 });
        await ds.query(`UPDATE accounts SET student_loan_plan = 'PLAN_2' WHERE id = $1`, [loan.id]);
        const fresh = must(await account(loan.id));
        const staged = await stage("plan-left", [edit("r", fresh, { interestRate: 6.2 })], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        // The user clears the plan on the profile since: the undo must not bring it back.
        await ds.query(`UPDATE user_profiles SET student_loan_plans = NULL WHERE user_id = $1`, [
          OWNER_ID,
        ]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(must(await account(loan.id)).interestRate).toBeNull();
        const rows: Array<{ p: string | null }> = await ds.query(
          `SELECT student_loan_plans AS p FROM user_profiles WHERE user_id = $1`,
          [OWNER_ID],
        );
        expect(must(rows[0]).p).toBeNull();
      });

      it("keeps a converted current account's 0% date through a type change and its undo", async () => {
        const now = new Date();
        const current = await insertAccount(OWNER_ID, { type: "Current", balance: -100 });
        await ds.query(
          `UPDATE accounts SET promo_zero_percent_until = '2027-03-31' WHERE id = $1`,
          [current.id],
        );
        const fresh = must(await account(current.id));
        const staged = await stage("promo-date-kept", [edit("t", fresh, { type: "Saving" })], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t"] }, now);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        const rows: Array<{ type: string; promo: string | null }> = await ds.query(
          `SELECT type, promo_zero_percent_until::text AS promo FROM accounts WHERE id = $1`,
          [current.id],
        );
        expect(rows).toEqual([{ type: "Current", promo: "2027-03-31" }]);
      });

      it("refuses a balance delete of a bank-connected account under the account's lock", async () => {
        const bank = await insertAccount(OWNER_ID, { connected: true });
        const row = await insertDetail(OWNER_ID, bank.id, 2026, 1, 800, "connected");
        const error = await caught(
          ds.transaction((em) =>
            balanceHandler.applyDelete(em, OWNER_ID, String(row.id), row.updatedAt),
          ),
          ConflictException,
        );
        expect(changeRefusalOf(error)).toBe("bank_connected");
        expect(await values(bank.id)).toEqual([[1, 800]]);
      });

      it("flags clashes inside the set: a month added twice, goal adds past a cap, a goal on a type that takes none", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        for (let i = 0; i < MAX_GOALS_PER_ACCOUNT - 1; i++) {
          await insertGoal(OWNER_ID, saver.id, 100 + i);
        }
        const other = await insertAccount(OWNER_ID, { name: "Other saver" });
        const staged = await stage(
          "in-set-clashes",
          [
            {
              ref: "a1",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-03", value: 10 },
            },
            {
              ref: "a2",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id.toUpperCase(), month: "2026-03", value: 20 },
            },
            // One place left on the account: the first goal add takes it.
            {
              ref: "g1",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: saver.id, targetAmount: 1 },
            },
            {
              ref: "g2",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: saver.id, targetAmount: 2 },
            },
            edit("t", other, { type: "Current" }),
            {
              ref: "g3",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: other.id, targetAmount: 3 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "a2", code: "month_recorded", field: "month" },
          { ref: "g2", code: "locked" },
          { ref: "g3", code: "retyped_in_set", field: "accountId" },
        ]);

        // A goal add staged before the type change: review flags the goal add.
        const third = await insertAccount(OWNER_ID, { name: "Third saver" });
        const first = await stage(
          "in-set-goal-first",
          [
            {
              ref: "g",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: third.id, targetAmount: 3 },
            },
          ],
          now,
        );
        const second = await svc.stageChanges(
          OWNER_ID,
          {
            batchId: first.batchId,
            idempotencyKey: "in-set-type-second",
            changes: [edit("t", third, { type: "Current" })],
          },
          now,
        );
        expect(second.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, first.batchId, {}, now);
        expect(preview.changes.map((x) => [x.ref, x.status, x.code ?? null])).toEqual([
          ["g", "conflict", "retyped_in_set"],
          ["t", "ready", null],
        ]);
      });

      it("holds a debt to one paid-off-by month in the set, and a debt made in the set to months", async () => {
        // Paid-off-by months are debt_payoff_goal changes (the "debt" data set); a savings goal
        // on a card, loan or mortgage is refused.
        const now = new Date();
        const loan = await insertAccount(OWNER_ID, { type: "Loan", balance: -1000 });
        const saver = await insertAccount(OWNER_ID, { name: "Becomes a card" });
        const staged = await stage(
          "payoff-in-set",
          [
            {
              ref: "p1",
              kind: "debt_payoff_goal",
              action: "add",
              fields: { accountId: loan.id, targetDate: "2028-01-01" },
            },
            {
              ref: "p2",
              kind: "debt_payoff_goal",
              action: "add",
              fields: { accountId: loan.id, targetDate: "2029-01-01" },
            },
            {
              ref: "s",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: loan.id, targetDate: "2029-01-01" },
            },
            edit("t", saver, { type: "Credit Card" }),
            {
              ref: "a",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: saver.id, targetAmount: 5 },
            },
            {
              ref: "m",
              kind: "debt_payoff_goal",
              action: "add",
              fields: { accountId: saver.id, targetDate: "2028-06-01" },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "p2", code: "locked" },
          { ref: "s", code: "invalid_fields", field: "accountId" },
          { ref: "a", code: "retyped_in_set", field: "accountId" },
        ]);
      });

      it("refuses a balance on an account the set deletes, whatever the id's case", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const staged = await stage(
          "case-parent",
          [
            { ref: "d", kind: "account", action: "delete", targetId: saver.id },
            {
              ref: "b",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id.toUpperCase(), month: "2026-03", value: 10 },
            },
            {
              ref: "g",
              kind: "savings_goal",
              action: "add",
              fields: { accountId: saver.id.toUpperCase(), targetAmount: 5 },
            },
          ],
          now,
        );
        expect(staged.changeErrors.map((e) => [e.ref, e.code])).toEqual([
          ["b", "deleted_in_set"],
          ["g", "deleted_in_set"],
        ]);
      });

      it("refuses a balance edit that the sign rule makes the same value", async () => {
        const now = new Date();
        const loan = await insertAccount(OWNER_ID, { type: "Loan", balance: -500 });
        const jan = await insertDetail(OWNER_ID, loan.id, 2026, 1, -500);
        const staged = await stage("same-signed", [balanceEdit("b", jan, 500)], now);
        expect(staged.changeErrors).toEqual([{ ref: "b", code: "no_change" }]);
      });

      it("judges a sign-equal edit by the type the same set gives the account", async () => {
        const now = new Date();
        // A loan holding -500 in January. Made a current account in the same set, January keeps
        // -500 (a debt moving to Current keeps its sign), so 500 is a real change there.
        const loan = await insertAccount(OWNER_ID, { type: "Loan", balance: -500 });
        const jan = await insertDetail(OWNER_ID, loan.id, 2026, 1, -500);
        const staged = await stage(
          "sign-equal-retyped",
          [edit("t", loan, { type: "Current" }), balanceEdit("b", jan, 500)],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((x) => [x.ref, x.status])).toEqual([
          ["t", "ready"],
          ["b", "ready"],
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t", "b"] }, now);
        expect(await values(loan.id)).toEqual([[1, 500]]);
        expect(must(await account(loan.id))).toMatchObject({ type: "Current", balance: 500 });
      });

      it("undoes an add back to the balance it replaced while the balance still holds the add", async () => {
        const now = new Date();
        // A balance of 1000 saved since January's 800 was recorded (the newest record is older).
        const saver = await insertAccount(OWNER_ID, { balance: 1000 });
        await insertDetail(OWNER_ID, saver.id, 2026, 1, 800);
        const staged = await stage(
          "add-undo-balance",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: saver.id, month: "2026-03", value: 950 },
            },
          ],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
        expect(must(await account(saver.id)).balance).toBe(950);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 1, kept: 0 });
        // 1000, the balance before the add, not January's 800.
        expect(must(await account(saver.id)).balance).toBe(1000);
      });

      it("undoes a balance edit back to a balance saved since the newest record (M-A)", async () => {
        const now = new Date();
        // A balance of 1000 saved since February's 700, the newest record, was recorded.
        const saver = await insertAccount(OWNER_ID, { balance: 1000 });
        await insertDetail(OWNER_ID, saver.id, 2026, 1, 500);
        const feb = await insertDetail(OWNER_ID, saver.id, 2026, 2, 700);
        const staged = await stage("ma-edit-balance", [balanceEdit("b", feb, 650)], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["b"] }, now);
        // The balance follows the newest month: 650.
        expect(must(await account(saver.id)).balance).toBe(650);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        // February is 700 again, and the balance is the 1000 the edit replaced, not 700.
        expect(await values(saver.id)).toEqual([
          [1, 500],
          [2, 700],
        ]);
        expect(must(await account(saver.id)).balance).toBe(1000);
      });

      it("undoes a balance delete back to a balance saved since the newest record (M-A)", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID, { balance: 1000 });
        await insertDetail(OWNER_ID, saver.id, 2026, 1, 500);
        const feb = await insertDetail(OWNER_ID, saver.id, 2026, 2, 700);
        const staged = await stage(
          "ma-delete",
          [{ ref: "d", kind: "balance", action: "delete", targetId: String(feb.id) }],
          now,
        );
        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          now,
        );
        // January is the newest month left: 500.
        expect(must(await account(saver.id)).balance).toBe(500);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await values(saver.id)).toEqual([
          [1, 500],
          [2, 700],
        ]);
        expect(must(await account(saver.id)).balance).toBe(1000);
      });

      it("keeps the balance the newest month gives when the type now refuses the one an edit replaced", async () => {
        const now = new Date();
        // A current account with 300 saved since January's -100; February -50 is the newest.
        const current = await insertAccount(OWNER_ID, { type: "Current", balance: 300 });
        await insertDetail(OWNER_ID, current.id, 2026, 1, -100);
        const feb = await insertDetail(OWNER_ID, current.id, 2026, 2, -50);
        const staged = await stage("ma-sign-refused", [balanceEdit("b", feb, -80)], now);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["b"] }, now);
        expect(must(await account(current.id)).balance).toBe(-80);
        // It becomes a credit card since: every amount is already negative, so nothing moves.
        await ds.query(`UPDATE accounts SET type = 'Credit Card' WHERE id = $1`, [current.id]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        // February is -50 again; 300 cannot go back on a credit card, so the balance is -50.
        expect(await values(current.id)).toEqual([
          [1, -100],
          [2, -50],
        ]);
        expect(must(await account(current.id))).toMatchObject({
          type: "Credit Card",
          balance: -50,
        });
      });

      it("undoes an add whose replaced balance the type now refuses, leaving the newest month's", async () => {
        const now = new Date();
        // A current account with 1000 saved since January's -100.
        const current = await insertAccount(OWNER_ID, { type: "Current", balance: 1000 });
        await insertDetail(OWNER_ID, current.id, 2026, 1, -100);
        const staged = await stage(
          "add-sign-refused",
          [
            {
              ref: "a",
              kind: "balance",
              action: "add",
              fields: { accountId: current.id, month: "2026-03", value: -200 },
            },
          ],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a"] }, now);
        expect(must(await account(current.id)).balance).toBe(-200);
        // A credit card since, the balance still -200: 1000 back would break the accounts CHECK.
        await ds.query(`UPDATE accounts SET type = 'Credit Card' WHERE id = $1`, [current.id]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 1, kept: 0 });
        expect(await values(current.id)).toEqual([[1, -100]]);
        expect(must(await account(current.id))).toMatchObject({
          type: "Credit Card",
          balance: -100,
        });
      });

      it("refuses an account delete whose undo could not put it back, at staging, review and commit", async () => {
        const now = new Date();
        const saver = await insertAccount(OWNER_ID);
        const taxRecords = (n: number) =>
          ds.query(
            `INSERT INTO tax_records (user_id, type, source, category, name, amount, date, account_id)
             SELECT $1, 'income', 'savings', 'interest', 'Interest ' || n, 1, '2026-01-01', $2
               FROM generate_series(1, $3::int) AS n`,
            [OWNER_ID, saver.id, n],
          );
        // As many Self Assessment records name the account as an undo snapshot holds: it stages.
        await taxRecords(1000);
        const staged = await stage(
          "delete-at-limit",
          [{ ref: "d", kind: "account", action: "delete", targetId: saver.id }],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        // One more since: review says why, and the commit refuses it with the same code.
        await taxRecords(1);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes.map((x) => [x.ref, x.status, x.code ?? null])).toEqual([
          ["d", "blocked", "too_large_to_undo"],
        ]);
        const error = await caught(
          svc.commit(
            OWNER_ID,
            staged.batchId,
            { version: 1, rows: ["d"], confirmDeletes: true },
            now,
          ),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          conflicts: [{ ref: "d", code: "too_large_to_undo" }],
        });
        expect(await account(saver.id)).toBeDefined();
        // Staged now, it is refused at once.
        const again = await stage(
          "delete-over-limit",
          [{ ref: "d", kind: "account", action: "delete", targetId: saver.id }],
          now,
        );
        expect(again.changeErrors).toEqual([{ ref: "d", code: "too_large_to_undo" }]);
      });
    });

    it("stages, commits and undoes more than 1,000 balance changes in one change set", async () => {
      const now = new Date();
      // Four savers with 251 past months each from January 2000 on (to November 2020): 1,004
      // balances, past the 1,000 account, balance and goal changes a change set held before
      // commits were batched.
      const savers: Array<AccountRow> = [];
      for (let i = 0; i < 4; i++) {
        const saver = await insertAccount(OWNER_ID, { balance: 900 });
        await ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           SELECT $1, $2::varchar, 2000 + n / 12, 1 + n % 12, 500, make_date(2000 + n / 12, 1 + n % 12, 1), 'manual'
             FROM generate_series(0, 250) AS n`,
          [saver.id, OWNER_ID],
        );
        savers.push(saver);
      }
      const rows = (await Promise.all(savers.map((saver) => details(saver.id)))).flat();
      const total = 1004;
      expect(rows).toHaveLength(total);
      const edits = rows.map((row, i) => balanceEdit(`b${i}`, row, 600));
      // In two calls, as an agent sends a large set in chunks.
      const first = await stage("many-first", edits.slice(0, 600), now);
      expect(first.changeErrors).toEqual([]);
      const second = await svc.stageChanges(
        OWNER_ID,
        { batchId: first.batchId, idempotencyKey: "many-second", changes: edits.slice(600) },
        now,
      );
      expect(second.changeErrors).toEqual([]);
      const preview = await svc.preview(OWNER_ID, first.batchId, {}, now);
      expect(preview.changes).toHaveLength(total);
      expect(preview.changes.every((c) => c.status === "ready")).toBe(true);

      await svc.commit(OWNER_ID, first.batchId, { version: 2, rows: edits.map((e) => e.ref) }, now);
      for (const saver of savers) {
        expect(new Set((await details(saver.id)).map((d) => d.value))).toEqual(new Set([600]));
        // The balance follows the newest month, now 600.
        expect(must(await account(saver.id)).balance).toBe(600);
      }

      const reverted = await svc.revert(OWNER_ID, first.batchId, now);
      expect(reverted.revert).toEqual({ restored: total, removed: 0, kept: 0 });
      for (const saver of savers) {
        expect(new Set((await details(saver.id)).map((d) => d.value))).toEqual(new Set([500]));
        // Back to the 900 saved since the newest month, as before the commit.
        expect(must(await account(saver.id)).balance).toBe(900);
      }
    });

    it("refuses a change set of more than 5,000 changes, whatever their kinds", async () => {
      const now = new Date();
      const saver = await insertAccount(OWNER_ID);
      const adds = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => ({
        ref: `a${i}`,
        kind: "balance" as const,
        action: "add" as const,
        fields: {
          accountId: saver.id,
          month: `${2000 + Math.floor(i / 12)}-${String(1 + (i % 12)).padStart(2, "0")}`,
          value: 1,
        },
      }));
      const error = await caught(
        svc.stageChanges(OWNER_ID, { idempotencyKey: "too-many", changes: adds }, now),
        BadRequestException,
      );
      expect(error.message).toBe(`At most ${MAX_IMPORT_ROWS} rows per import`);
      // Refused whole: no change set was created, and no value saved.
      expect(
        await ds.query(`SELECT id FROM import_batches WHERE user_id = $1`, [OWNER_ID]),
      ).toEqual([]);
      expect(await details(saver.id)).toEqual([]);
    });

    it(
      "stages, commits and undoes 100 account edits and deletes, and refuses one more",
      { timeout: 60_000 },
      async () => {
        expect(MAX_ACCOUNT_CHANGES).toBe(100);
        const now = new Date();
        const accounts: Array<{ id: string; updatedAt: Date }> = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           SELECT $1, 'Saver ' || n, 'Saving', 100, 'GBP' FROM generate_series(1, 101) AS n
           RETURNING id, updated_at AS "updatedAt"`,
          [OWNER_ID],
        );
        // 80 interest rate edits and 20 deletes: the first 100 accounts, one change each.
        const changes = accounts.map((row, i): StageChangesInput["changes"][number] =>
          i % 5 === 4
            ? {
                ref: `d${i}`,
                kind: "account",
                action: "delete",
                targetId: row.id,
                version: etagFor(row.updatedAt),
              }
            : {
                ref: `e${i}`,
                kind: "account",
                action: "edit",
                targetId: row.id,
                version: etagFor(row.updatedAt),
                fields: { interestRate: 2.5 },
              },
        );
        const atCap = changes.slice(0, 100);
        const balance = {
          ref: "b",
          kind: "balance" as const,
          action: "add" as const,
          fields: { accountId: must(accounts[100], "last account").id, month: "2020-01", value: 7 },
        };

        // 101 in one call: refused whole, nothing created.
        const once = await caught(
          stage("accounts-over", [...changes, balance], now),
          BadRequestException,
        );
        expect(once.message).toBe("At most 100 account edits and deletes per import");
        expect(
          await ds.query(`SELECT id FROM import_batches WHERE user_id = $1`, [OWNER_ID]),
        ).toEqual([]);

        // 100 in two chunks, with a balance add, which the account cap does not count.
        const first = await stage("accounts-first", [...atCap.slice(0, 60), balance], now);
        expect(first.changeErrors).toEqual([]);
        const second = await svc.stageChanges(
          OWNER_ID,
          { batchId: first.batchId, idempotencyKey: "accounts-second", changes: atCap.slice(60) },
          now,
        );
        expect(second.changeErrors).toEqual([]);
        expect(second.rows).toBe(101);

        // A 101st account change in a later chunk is refused, and the change set keeps its 101 rows.
        const third = await caught(
          svc.stageChanges(
            OWNER_ID,
            {
              batchId: first.batchId,
              idempotencyKey: "accounts-third",
              changes: changes.slice(100),
            },
            now,
          ),
          BadRequestException,
        );
        expect(third.message).toBe("At most 100 account edits and deletes per import");
        const [batch] = await ds.query(
          `SELECT jsonb_array_length(payload->'changes') AS rows, payload->'chunkKeys' AS keys
           FROM import_batches WHERE id = $1`,
          [first.batchId],
        );
        expect(batch).toEqual({ rows: 101, keys: ["accounts-second"] });
        const after = async (): Promise<Array<{ left: number; edited: number }>> =>
          ds.query(
            `SELECT count(*)::int AS left, count(*) FILTER (WHERE interest_rate = 2.5)::int AS edited
             FROM accounts WHERE user_id = $1`,
            [OWNER_ID],
          );

        // A set staged under an older limit, with a 101st account change (the last account's
        // edit, put in the payload as staging would have): ticked with the rest, the commit
        // refuses it with the same message, and nothing is saved.
        await ds.query(
          `UPDATE import_batches
              SET payload = jsonb_set(payload, '{changes}', (payload->'changes') || jsonb_build_array(
                    (SELECT c FROM jsonb_array_elements(payload->'changes') c WHERE c->>'ref' = 'e0')
                      || jsonb_build_object('ref', 'late', 'targetId', $2::text, 'version', $3::text)))
            WHERE id = $1`,
          [
            first.batchId,
            must(accounts[100], "last account").id,
            etagFor(must(accounts[100], "last account").updatedAt),
          ],
        );
        const late = await caught(
          svc.commit(
            OWNER_ID,
            first.batchId,
            { version: 2, rows: [...atCap.map((c) => c.ref), "b", "late"], confirmDeletes: true },
            now,
          ),
          BadRequestException,
        );
        expect(late.message).toBe("At most 100 account edits and deletes per import");
        expect(await after()).toEqual([{ left: 101, edited: 0 }]);
        expect(await details(must(accounts[100], "last account").id)).toEqual([]);
        const [open] = await ds.query(`SELECT status FROM import_batches WHERE id = $1`, [
          first.batchId,
        ]);
        expect(open).toEqual({ status: "staged" });

        // The 100 ticked without it commit.
        await svc.commit(
          OWNER_ID,
          first.batchId,
          { version: 2, rows: [...atCap.map((c) => c.ref), "b"], confirmDeletes: true },
          now,
        );
        // 101 - 20 deleted = 81 left, 80 of them edited.
        expect(await after()).toEqual([{ left: 81, edited: 80 }]);
        expect(await details(must(accounts[100], "last account").id)).toHaveLength(1);

        const reverted = await svc.revert(OWNER_ID, first.batchId, now);
        expect(reverted.revert).toEqual({ restored: 100, removed: 1, kept: 0 });
        expect(await after()).toEqual([{ left: 101, edited: 0 }]);
        expect(await details(must(accounts[100], "last account").id)).toEqual([]);
      },
    );

    it(
      "bounds the months of history the set's type changes and deletes carry, at staging and at commit",
      { timeout: 60_000 },
      async () => {
        expect(MAX_ACCOUNT_CHANGE_MONTHS).toBe(12_000);
        const now = new Date();
        /** An account of `months` positive month-end values from January 1990 on. */
        const withMonths = async (name: string, months: number) => {
          const row = await insertAccount(OWNER_ID, { name });
          await ds.query(
            `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
             SELECT $1, $2::varchar, 1990 + n / 12, 1 + n % 12, 500,
                    make_date(1990 + n / 12, 1 + n % 12, 1), 'manual'
               FROM generate_series(0, $3::int - 1) AS n`,
            [row.id, OWNER_ID, months],
          );
          return must(await account(row.id), "account");
        };
        const a = await withMonths("A", 6000);
        const b = await withMonths("B", 6000);
        const c = await withMonths("C", 1);
        const d = await withMonths("D", 6000);
        const e = await withMonths("E", 6000);
        const typeA = edit("ta", a, { type: "Loan" });
        const typeB = edit("tb", b, { type: "Loan" });
        // An interest rate edit reads no month, so D's 6,000 do not count.
        const rateD = edit("rd", d, { interestRate: 3 });
        // Nor does an edit that sends the type E has now: it re-signs nothing.
        const keepE = edit("ke", e, { type: "Saving", interestRate: 1 });
        // The caps refuse before any row is checked: no account edit is tried in a savepoint.
        const tried = vi.spyOn(accountHandler, "checkFields");
        const deleteC: StagedRow = {
          ref: "dc",
          kind: "account",
          action: "delete",
          targetId: c.id,
          version: etagFor(c.updatedAt),
        };
        const batches = async (): Promise<Array<{ status: string; rows: number }>> =>
          ds.query(
            `SELECT status, jsonb_array_length(payload->'changes') AS rows
               FROM import_batches WHERE user_id = $1`,
            [OWNER_ID],
          );

        // 6,000 + 6,000 + 1 = 12,001 months in one call: refused whole, nothing created.
        const over = await caught(
          stage("months-over", [typeA, typeB, rateD, deleteC], now),
          BadRequestException,
        );
        expect(over.message).toBe(ACCOUNT_CHANGE_MONTHS_CAP);
        expect(over.message).toBe(
          "These account type changes and deletes cover more than 12,000 months of balance history. Split them into smaller change sets",
        );
        expect(tried).not.toHaveBeenCalled();
        expect(await batches()).toEqual([]);

        // 6,000 + 6,000 = 12,000, at the bound, with the cheap edits: staged.
        const first = await stage("months-first", [typeA, typeB, rateD, keepE], now);
        expect(first.changeErrors).toEqual([]);
        expect(first.rows).toBe(4);
        expect(tried).toHaveBeenCalledTimes(4);
        tried.mockClear();

        // The delete of C's one month in a later chunk passes the bound: refused, and the change
        // set keeps its four rows.
        const later = await caught(
          svc.stageChanges(
            OWNER_ID,
            { batchId: first.batchId, idempotencyKey: "months-later", changes: [deleteC] },
            now,
          ),
          BadRequestException,
        );
        expect(later.message).toBe(ACCOUNT_CHANGE_MONTHS_CAP);
        expect(tried).not.toHaveBeenCalled();
        expect(await batches()).toEqual([{ status: "staged", rows: 4 }]);

        // A month recorded on A since staging puts the set at 12,001: the commit refuses it with
        // the same message before anything is saved.
        await insertDetail(OWNER_ID, a.id, 2600, 1, 500);
        const late = await caught(
          svc.commit(OWNER_ID, first.batchId, { version: 1, rows: ["ta", "tb", "rd"] }, now),
          BadRequestException,
        );
        expect(late.message).toBe(ACCOUNT_CHANGE_MONTHS_CAP);
        expect(await batches()).toEqual([{ status: "staged", rows: 4 }]);
        expect(must(await account(a.id)).type).toBe("Saving");
        expect(must(await account(b.id)).type).toBe("Saving");
        expect(must(await account(d.id)).interestRate).toBeNull();
        expect(await negative(b.id)).toBe(0);

        // Only the ticked changes count: B's 6,000 and D's cheap edit commit, A untouched.
        await svc.commit(OWNER_ID, first.batchId, { version: 1, rows: ["tb", "rd"] }, now);
        expect(must(await account(b.id)).type).toBe("Loan");
        expect(await negative(b.id)).toBe(6000);
        expect(must(await account(d.id)).interestRate).toBe(3);
        expect(must(await account(a.id)).type).toBe("Saving");

        const reverted = await svc.revert(OWNER_ID, first.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
        expect(must(await account(b.id)).type).toBe("Saving");
        expect(await negative(b.id)).toBe(0);
        expect(must(await account(d.id)).interestRate).toBeNull();
      },
    );

    it(
      "undoes a type change of a 6,001-month account with mixed signs to every month exactly",
      { timeout: 60_000 },
      async () => {
        // No database rule caps an account's months (the unique key is account, year and month,
        // and no CHECK bounds the year); only the app's writers keep to January 2000 on. So more
        // than a delete's undo keeps (6,000, ACCOUNT_UNDO_LIMITS) is reachable, and a type change
        // of it is under the months bound: its undo must keep every month it re-signed.
        const now = new Date();
        const months = 6001;
        const row = await insertAccount(OWNER_ID, { name: "Long current", type: "Current" });
        // Overdrawn every third month, so the re-sign flips some months and leaves others.
        await ds.query(
          `INSERT INTO account_details (account_id, user_id, year, month, value, as_of_date, source)
           SELECT $1, $2::varchar, 1500 + n / 12, 1 + n % 12,
                  CASE WHEN n % 3 = 0 THEN -(n % 997 + 0.01) ELSE n % 991 + 0.5 END,
                  make_date(1500 + n / 12, 1 + n % 12, 1), 'manual'
             FROM generate_series(0, $3::int - 1) AS n`,
          [row.id, OWNER_ID, months],
        );
        const current = must(await account(row.id), "account");
        const before = (await details(row.id)).map((d) => [d.id, d.value]);
        expect(before).toHaveLength(months);
        const flipped = before.filter(([, value]) => Number(value) > 0).length;
        expect(flipped).toBe(4000);

        const staged = await stage("long-retype", [edit("t", current, { type: "Loan" })], now);
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["t"] }, now);
        expect(must(await account(row.id)).type).toBe("Loan");
        expect(await negative(row.id)).toBe(months);

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        const restored = must(await account(row.id), "account");
        expect(restored.type).toBe("Current");
        expect(restored.balance).toBe(current.balance);
        expect((await details(row.id)).map((d) => [d.id, d.value])).toEqual(before);
      },
    );

    it("never stages, shows, saves or undoes another user's accounts, balances, goals or batch", async () => {
      const now = new Date();
      const theirs = await insertAccount(OTHER_ID, { name: "Their saver" });
      const theirDetail = await insertDetail(OTHER_ID, theirs.id, 2026, 1, 500);
      const theirGoal = await insertGoal(OTHER_ID, theirs.id, 100);
      const mine = await insertAccount(OWNER_ID);
      const staged = await stage(
        "idor-account-changes",
        [
          {
            ref: "ae",
            kind: "account",
            action: "edit",
            targetId: theirs.id,
            fields: { interestRate: 1 },
          },
          { ref: "ad", kind: "account", action: "delete", targetId: theirs.id },
          {
            ref: "be",
            kind: "balance",
            action: "edit",
            targetId: String(theirDetail.id),
            fields: { value: 1 },
          },
          { ref: "bd", kind: "balance", action: "delete", targetId: String(theirDetail.id) },
          {
            ref: "ba",
            kind: "balance",
            action: "add",
            fields: { accountId: theirs.id, month: "2026-03", value: 1 },
          },
          {
            ref: "ge",
            kind: "savings_goal",
            action: "edit",
            targetId: theirGoal.id,
            fields: { targetAmount: 1 },
          },
          { ref: "gd", kind: "savings_goal", action: "delete", targetId: theirGoal.id },
          {
            ref: "ga",
            kind: "savings_goal",
            action: "add",
            fields: { accountId: theirs.id, targetAmount: 1 },
          },
          {
            ref: "ok",
            kind: "account",
            action: "edit",
            targetId: mine.id,
            fields: { interestRate: 2 },
          },
        ],
        now,
      );
      expect(staged.changeErrors.map((e) => [e.ref, e.code])).toEqual([
        ["ae", "target_not_found"],
        ["ad", "target_not_found"],
        ["be", "target_not_found"],
        ["bd", "target_not_found"],
        ["ba", "invalid_fields"],
        ["ge", "target_not_found"],
        ["gd", "target_not_found"],
        ["ga", "invalid_fields"],
      ]);
      await expect(svc.preview(OTHER_ID, staged.batchId, {}, now)).rejects.toThrow(
        NotFoundException,
      );
      await expect(
        svc.commit(OTHER_ID, staged.batchId, { version: 1, rows: ["ok"] }, now),
      ).rejects.toThrow(NotFoundException);
      await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["ok"] }, now);
      await expect(svc.revert(OTHER_ID, staged.batchId, now)).rejects.toThrow(NotFoundException);
      expect(must(await account(theirs.id)).interestRate).toBeNull();
      expect((await details(theirs.id)).map((d) => d.value)).toEqual([500]);
      expect((await goals(theirs.id)).map((g) => g.targetAmount)).toEqual([100]);
    });
  },
);
