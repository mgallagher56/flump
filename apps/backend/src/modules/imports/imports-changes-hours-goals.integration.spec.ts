import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { ImportsService } from "./imports.service";
import type { StageChangesInput } from "./imports.types";

// Staging, review, commit and undo of hours log stretches (pay_hours_entry) and debts'
// paid-off-by months (debt_payoff_goal) against real Postgres, through the hours log's and the
// goals' own writes. This suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_tools_test \
//     bunx vitest run src/modules/imports/imports-changes-hours-goals.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-hours-goals";
const OTHER_ID = "other-hours-goals";

const hoursAdd = (ref: string, periodStart: string, periodEnd: string, hours: number) => ({
  ref,
  kind: "pay_hours_entry" as const,
  action: "add" as const,
  fields: { periodStart, periodEnd, hours },
});

const payoffAdd = (ref: string, accountId: string, targetDate: string) => ({
  ref,
  kind: "debt_payoff_goal" as const,
  action: "add" as const,
  fields: { accountId, targetDate },
});

const payoffEdit = (ref: string, targetId: string, version: string) => ({
  ref,
  kind: "debt_payoff_goal" as const,
  action: "edit" as const,
  targetId,
  version,
  fields: { targetDate: "2027-09-01" },
});

interface PayRow {
  payBasis: string;
  annualSalary: number | null;
  monthlyTakeHome: number | null;
  loggedHoursAWeek: number | null;
  updatedAt: Date;
}

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over the hours log and paid-off-by months (real Postgres)",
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
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const stage = (key: string, changes: StageChangesInput["changes"], now = new Date()) =>
      svc.stageChanges(OWNER_ID, { idempotencyKey: key, changes }, now);

    /** Hourly pay: £15 an hour, 20 usual hours (£15 x 20 x 52 = £15,600), a typed take-home. */
    const insertHourlyProfile = async (userId = OWNER_ID, payBasis = "hourly") => {
      await ds.query(
        `INSERT INTO user_profiles (user_id, pay_basis, hourly_rate, usual_hours_a_week,
                                    annual_salary, monthly_take_home, updated_at)
         VALUES ($1, $2, 15, 20, 15600, 1100,
                 date_trunc('milliseconds', now()) - interval '1 day')`,
        [userId, payBasis],
      );
    };

    const pay = async (userId = OWNER_ID): Promise<PayRow> => {
      const rows: Array<PayRow> = await ds.query(
        `SELECT pay_basis AS "payBasis", annual_salary::float AS "annualSalary",
                monthly_take_home::float AS "monthlyTakeHome",
                logged_hours_a_week::float AS "loggedHoursAWeek", updated_at AS "updatedAt"
           FROM user_profiles WHERE user_id = $1`,
        [userId],
      );
      return must(rows[0], "profile");
    };

    const insertStretch = async (start: string, end: string, hours: number, userId = OWNER_ID) => {
      const [row]: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO pay_hours (user_id, period_start, period_end, hours, updated_at)
         VALUES ($1, $2, $3, $4, date_trunc('milliseconds', now()) - interval '1 day')
         RETURNING id, updated_at AS "updatedAt"`,
        [userId, start, end, hours],
      );
      return must(row, "stretch");
    };

    const stretches = async (userId = OWNER_ID) => {
      const rows: Array<{ id: string; start: string; end: string; hours: number }> = await ds.query(
        `SELECT id, to_char(period_start, 'YYYY-MM-DD') AS "start",
                  to_char(period_end, 'YYYY-MM-DD') AS "end", hours::float AS hours
             FROM pay_hours WHERE user_id = $1 ORDER BY period_start`,
        [userId],
      );
      return rows;
    };

    const insertAccount = async (type: string, name = "Account", userId = OWNER_ID) => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency, interest_rate)
         VALUES ($1, $2, $3, -2400, 'GBP', 20) RETURNING id`,
        [userId, name, type],
      );
      return must(row, "account").id;
    };

    const insertGoal = async (
      accountId: string,
      targetAmount: number | null,
      targetDate: string | null,
    ) => {
      const [row]: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO account_goals (user_id, account_id, target_amount, target_date, updated_at)
         VALUES ($1, $2, $3, $4, date_trunc('milliseconds', now()) - interval '1 day')
         RETURNING id, updated_at AS "updatedAt"`,
        [OWNER_ID, accountId, targetAmount, targetDate],
      );
      return must(row, "goal");
    };

    const goals = async (accountId: string) => {
      const rows: Array<{ id: string; targetAmount: number | null; targetDate: string | null }> =
        await ds.query(
          `SELECT id, target_amount::float AS "targetAmount",
                  to_char(target_date, 'YYYY-MM-DD') AS "targetDate"
             FROM account_goals WHERE account_id = $1 ORDER BY created_at`,
          [accountId],
        );
      return rows;
    };

    /** An account's version, as list_accounts gives it. */
    const accountVersion = async (id: string) => {
      const [row]: Array<{ updatedAt: Date }> = await ds.query(
        `SELECT updated_at AS "updatedAt" FROM accounts WHERE id = $1`,
        [id],
      );
      return etagFor(must(row, "account").updatedAt);
    };

    describe("pay_hours_entry", () => {
      it("previews, commits and undoes two weeks: the average, the salary and the take-home it clears", async () => {
        await insertHourlyProfile();
        const staged = await stage("hours-add", [
          hoursAdd("a", "2026-11-02", "2026-11-08", 30),
          hoursAdd("b", "2026-11-09", "2026-11-15", 40),
        ]);
        expect(staged.changeErrors).toEqual([]);
        // Nothing is saved at staging.
        expect(await stretches()).toEqual([]);

        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, new Date());
        expect(preview.changes[0]).toMatchObject({
          kind: "pay_hours_entry",
          status: "ready",
          title: "Logged hours",
          fields: [
            { name: "periodStart", before: null, after: "2026-11-02", format: "date" },
            { name: "periodEnd", before: null, after: "2026-11-08", format: "date" },
            { name: "hours", before: null, after: 30, format: "number" },
          ],
        });

        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["a", "b"] }, new Date());
        expect((await stretches()).map((s) => [s.start, s.end, s.hours])).toEqual([
          ["2026-11-02", "2026-11-08", 30],
          ["2026-11-09", "2026-11-15", 40],
        ]);
        // 30 + 40 hours over 14 days x 7 = 35 a week; £15 x 35 x 52 = £27,300. The salary moved,
        // so the typed take-home is cleared, as the Income page's own add does.
        expect(await pay()).toMatchObject({
          loggedHoursAWeek: 35,
          annualSalary: 27_300,
          monthlyTakeHome: null,
        });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, new Date());
        expect(reverted.revert).toEqual({ restored: 0, removed: 2, kept: 0 });
        expect(await stretches()).toEqual([]);
        // Back to the usual 20 hours: £15,600, and the take-home figure the add cleared.
        expect(await pay()).toMatchObject({
          loggedHoursAWeek: null,
          annualSalary: 15_600,
          monthlyTakeHome: 1100,
        });
      });

      it("refuses at staging a stretch that overlaps a saved one, another in the set, or ends after today", async () => {
        await insertHourlyProfile();
        await insertStretch("2026-11-02", "2026-11-08", 30);
        const staged = await stage("hours-refused", [
          hoursAdd("o", "2026-11-08", "2026-11-14", 10),
          hoursAdd("x", "2026-11-16", "2026-11-22", 10),
          hoursAdd("y", "2026-11-22", "2026-11-28", 10),
          hoursAdd("f", "2099-01-01", "2099-01-07", 10),
        ]);
        expect(staged.changeErrors).toEqual([
          { ref: "o", code: "locked" },
          { ref: "y", code: "locked" },
          { ref: "f", code: "invalid_fields", field: "periodEnd" },
        ]);
      });

      it("refuses hours before how the user is paid is saved", async () => {
        const staged = await stage("hours-no-profile", [
          hoursAdd("a", "2026-11-02", "2026-11-08", 30),
        ]);
        expect(staged.changeErrors.map((e) => [e.ref, e.code])).toEqual([["a", "invalid_fields"]]);
      });

      it("commits and undoes an edit and a delete, putting the deleted stretch back with its id", async () => {
        await insertHourlyProfile();
        const first = await insertStretch("2026-11-02", "2026-11-08", 30);
        const second = await insertStretch("2026-11-09", "2026-11-15", 40);
        const staged = await stage("hours-edit-delete", [
          {
            ref: "e",
            kind: "pay_hours_entry",
            action: "edit",
            targetId: first.id,
            version: etagFor(first.updatedAt),
            fields: { hours: 44 },
          },
          {
            ref: "d",
            kind: "pay_hours_entry",
            action: "delete",
            targetId: second.id,
            version: etagFor(second.updatedAt),
          },
        ]);
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, new Date());
        expect(preview.changes.map((c) => [c.ref, c.status, c.fields])).toEqual([
          ["e", "ready", [{ name: "hours", before: 30, after: 44, format: "number" }]],
          [
            "d",
            "ready",
            [
              { name: "periodStart", before: "2026-11-09", after: null, format: "date" },
              { name: "periodEnd", before: "2026-11-15", after: null, format: "date" },
              { name: "hours", before: 40, after: null, format: "number" },
            ],
          ],
        ]);

        await svc.commit(
          OWNER_ID,
          staged.batchId,
          { version: 1, rows: ["e", "d"], confirmDeletes: true },
          new Date(),
        );
        expect((await stretches()).map((s) => [s.id, s.hours])).toEqual([[first.id, 44]]);
        // 44 hours over 7 days = 44 a week; £15 x 44 x 52 = £34,320.
        expect(await pay()).toMatchObject({ loggedHoursAWeek: 44, annualSalary: 34_320 });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, new Date());
        expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
        expect((await stretches()).map((s) => [s.id, s.hours])).toEqual([
          [first.id, 30],
          [second.id, 40],
        ]);
      });

      it("saves a profile edit to hourly pay before the hours, and undoes both", async () => {
        await insertHourlyProfile(OWNER_ID, "salary");
        const before = await pay();
        const staged = await stage("hours-with-profile", [
          // Staged after the hours, applied before them (commitOrder).
          hoursAdd("h", "2026-11-02", "2026-11-08", 40),
          {
            ref: "p",
            kind: "profile_finance",
            action: "edit",
            version: etagFor(before.updatedAt),
            fields: { payBasis: "hourly", hourlyRate: 15, usualHoursAWeek: 20 },
          },
        ]);
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["h", "p"] }, new Date());
        // Hourly at £15 and the 40 logged hours: £15 x 40 x 52 = £31,200.
        expect(await pay()).toMatchObject({
          payBasis: "hourly",
          loggedHoursAWeek: 40,
          annualSalary: 31_200,
        });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, new Date());
        expect(reverted.revert).toEqual({ restored: 1, removed: 1, kept: 0 });
        expect(await pay()).toMatchObject({
          payBasis: "salary",
          loggedHoursAWeek: null,
          annualSalary: 15_600,
          monthlyTakeHome: 1100,
        });
      });

      it("never reads or changes another user's stretch", async () => {
        await insertHourlyProfile();
        await insertHourlyProfile(OTHER_ID);
        const theirs = await insertStretch("2026-11-02", "2026-11-08", 30, OTHER_ID);
        const staged = await stage("hours-other", [
          {
            ref: "d",
            kind: "pay_hours_entry",
            action: "delete",
            targetId: theirs.id,
            version: etagFor(theirs.updatedAt),
          },
          // The other user's dates are free for this user.
          hoursAdd("a", "2026-11-02", "2026-11-08", 10),
        ]);
        expect(staged.changeErrors).toEqual([{ ref: "d", code: "target_not_found" }]);
        expect(await stretches(OTHER_ID)).toHaveLength(1);
      });
    });

    describe("debt_payoff_goal", () => {
      it("previews, commits and undoes a paid-off-by month on a loan", async () => {
        const loan = await insertAccount("Loan", "Car loan");
        const staged = await stage("payoff-add", [payoffAdd("g", loan, "2028-06-01")]);
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, new Date());
        expect(preview.changes[0]).toMatchObject({
          kind: "debt_payoff_goal",
          status: "ready",
          title: "Car loan",
          fields: [{ name: "targetDate", before: null, after: "June 2028", format: "text" }],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["g"] }, new Date());
        expect(await goals(loan)).toMatchObject([{ targetAmount: null, targetDate: "2028-06-01" }]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, new Date());
        expect(reverted.revert).toEqual({ restored: 0, removed: 1, kept: 0 });
        expect(await goals(loan)).toEqual([]);
      });

      it("refuses a student loan, a saver, a second month on one debt and a day other than the first", async () => {
        const studentLoan = await insertAccount("Student Loan");
        const saver = await insertAccount("Saving");
        const card = await insertAccount("Credit Card");
        const loan = await insertAccount("Loan");
        await insertGoal(loan, null, "2028-01-01");
        const staged = await stage("payoff-refused", [
          payoffAdd("s", studentLoan, "2028-01-01"),
          payoffAdd("v", saver, "2028-01-01"),
          payoffAdd("l", loan, "2029-01-01"),
          payoffAdd("c1", card, "2028-01-01"),
          payoffAdd("c2", card, "2029-01-01"),
          payoffAdd("d", card, "2028-01-15"),
        ]);
        expect(staged.changeErrors).toEqual([
          { ref: "s", code: "invalid_fields", field: "accountId" },
          { ref: "v", code: "invalid_fields", field: "accountId" },
          { ref: "l", code: "locked" },
          { ref: "c2", code: "locked" },
          { ref: "d", code: "invalid_fields", field: "targetDate" },
        ]);
      });

      it("takes a debt made in the set, and refuses one the set makes a saver", async () => {
        const saver = await insertAccount("Saving", "Becomes a card");
        const card = await insertAccount("Credit Card", "Becomes a saver");
        const staged = await stage("payoff-retyped", [
          {
            ref: "t1",
            kind: "account",
            action: "edit",
            targetId: saver,
            version: await accountVersion(saver),
            fields: { type: "Credit Card" },
          },
          {
            ref: "t2",
            kind: "account",
            action: "edit",
            targetId: card,
            version: await accountVersion(card),
            fields: { type: "Saving" },
          },
          payoffAdd("ok", saver, "2028-06-01"),
          payoffAdd("no", card, "2028-06-01"),
        ]);
        expect(staged.changeErrors).toEqual([
          { ref: "no", code: "retyped_in_set", field: "accountId" },
        ]);
      });

      it("edits and deletes a month through its own kind, and savings_goal can reach neither", async () => {
        const loan = await insertAccount("Loan");
        const goal = await insertGoal(loan, null, "2028-01-01");
        const staged = await stage("payoff-edit", [
          {
            ref: "e",
            kind: "debt_payoff_goal",
            action: "edit",
            targetId: goal.id,
            version: etagFor(goal.updatedAt),
            fields: { targetDate: "2027-09-01" },
          },
          {
            ref: "s",
            kind: "savings_goal",
            action: "delete",
            targetId: goal.id,
            version: etagFor(goal.updatedAt),
          },
          {
            ref: "sa",
            kind: "savings_goal",
            action: "add",
            fields: { accountId: loan, targetDate: "2029-01-01" },
          },
        ]);
        expect(staged.changeErrors).toEqual([
          { ref: "s", code: "target_not_found" },
          { ref: "sa", code: "invalid_fields", field: "accountId" },
        ]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, new Date());
        expect(await goals(loan)).toMatchObject([{ id: goal.id, targetDate: "2027-09-01" }]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, new Date());
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await goals(loan)).toMatchObject([{ id: goal.id, targetDate: "2028-01-01" }]);

        // A delete, then its undo puts the month back with its id.
        const [fresh]: Array<{ updatedAt: Date }> = await ds.query(
          `SELECT updated_at AS "updatedAt" FROM account_goals WHERE id = $1`,
          [goal.id],
        );
        const deleted = await stage("payoff-delete", [
          {
            ref: "d",
            kind: "debt_payoff_goal",
            action: "delete",
            targetId: goal.id,
            version: etagFor(must(fresh, "goal").updatedAt),
          },
        ]);
        expect(deleted.changeErrors).toEqual([]);
        await svc.commit(
          OWNER_ID,
          deleted.batchId,
          { version: 1, rows: ["d"], confirmDeletes: true },
          new Date(),
        );
        expect(await goals(loan)).toEqual([]);
        await svc.revert(OWNER_ID, deleted.batchId, new Date());
        expect(await goals(loan)).toMatchObject([{ id: goal.id, targetDate: "2028-01-01" }]);
      });

      it("undoes an edit of a month saved on a day that is not the first", async () => {
        const loan = await insertAccount("Loan");
        const goal = await insertGoal(loan, null, "2027-03-15");
        const staged = await stage("payoff-midmonth", [
          {
            ref: "e",
            kind: "debt_payoff_goal",
            action: "edit",
            targetId: goal.id,
            version: etagFor(goal.updatedAt),
            fields: { targetDate: "2027-09-01" },
          },
        ]);
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["e"] }, new Date());
        expect(await goals(loan)).toMatchObject([{ id: goal.id, targetDate: "2027-09-01" }]);
        const reverted = await svc.revert(OWNER_ID, staged.batchId, new Date());
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await goals(loan)).toMatchObject([{ id: goal.id, targetDate: "2027-03-15" }]);
      });

      it("refuses at commit a month edit when its account is a saver by then, and one the set makes a saver", async () => {
        const loan = await insertAccount("Loan");
        const goal = await insertGoal(loan, null, "2028-01-01");
        // Retyped after staging.
        const staged = await stage("payoff-retyped-after", [
          payoffEdit("e", goal.id, etagFor(goal.updatedAt)),
        ]);
        expect(staged.changeErrors).toEqual([]);
        await ds.query(`UPDATE accounts SET type = 'Saving' WHERE id = $1`, [loan]);
        const review = await svc.preview(OWNER_ID, staged.batchId, {}, new Date());
        expect(review.changes.find((row) => row.ref === "e")).toMatchObject({
          status: "conflict",
          code: "target_not_found",
        });
        // Retyped by an account edit of the same set.
        await ds.query(`UPDATE accounts SET type = 'Loan' WHERE id = $1`, [loan]);
        const [fresh]: Array<{ updatedAt: Date }> = await ds.query(
          `SELECT updated_at AS "updatedAt" FROM accounts WHERE id = $1`,
          [loan],
        );
        const [freshGoal]: Array<{ updatedAt: Date }> = await ds.query(
          `SELECT updated_at AS "updatedAt" FROM account_goals WHERE id = $1`,
          [goal.id],
        );
        const together = await stage("payoff-retyped-set", [
          {
            ref: "t",
            kind: "account",
            action: "edit",
            targetId: loan,
            version: etagFor(must(fresh, "account").updatedAt),
            fields: { type: "Saving" },
          },
          payoffEdit("e2", goal.id, etagFor(must(freshGoal, "goal").updatedAt)),
        ]);
        const review2 = await svc.preview(OWNER_ID, together.batchId, {}, new Date());
        expect(review2.changes.find((row) => row.ref === "e2")).toMatchObject({
          status: "conflict",
          code: "retyped_in_set",
        });
      });

      it("keeps a savings goal with an amount on a debt as a savings goal", async () => {
        const loan = await insertAccount("Loan");
        const older = await insertGoal(loan, 500, null);
        const staged = await stage("payoff-older", [
          {
            ref: "p",
            kind: "debt_payoff_goal",
            action: "edit",
            targetId: older.id,
            version: etagFor(older.updatedAt),
            fields: { targetDate: "2028-01-01" },
          },
          {
            ref: "s",
            kind: "savings_goal",
            action: "edit",
            targetId: older.id,
            version: etagFor(older.updatedAt),
            fields: { targetAmount: null, targetDate: "2028-01-01" },
          },
        ]);
        // Not a paid-off-by month, and a savings goal edit never turns it into one.
        expect(staged.changeErrors).toEqual([
          { ref: "p", code: "target_not_found" },
          { ref: "s", code: "invalid_fields", field: "targetAmount" },
        ]);
      });
    });
  },
);
