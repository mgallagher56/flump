import "reflect-metadata";
import { etagFor } from "@flump/api-contract";
import type { GoalOrderEntry } from "@flump/api-contract";
import { ConflictException, ForbiddenException, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import type { JsonObject } from "../../entities/import-batch.entity";
import { RetirementPlan } from "../../entities/retirement-plan.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { ALL_AREAS_ON, FakeFeatureStates } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { RetirementService } from "../retirement/retirement.service";
import { ImportsService } from "./imports.service";
import type { StageChangesInput } from "./imports.types";

// Agent change sets PR H: staging, review, commit and undo of retirement plan and profile
// financial detail changes against real Postgres, through the plan's and the profile's own
// writes. This suite DROPs the public schema:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_h_test \
//     bunx vitest run src/modules/imports/imports-changes-profile.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const OWNER_ID = "owner-profile-changes";
const OTHER_ID = "other-profile-changes";
const ABSENT = etagFor(new Date(0));

/** A profile edit with no version, for staging rules that refuse it. */
const profileEdit = (ref: string, fields: JsonObject) => ({
  ref,
  kind: "profile_finance" as const,
  action: "edit" as const,
  fields,
});

/** A plan edit whose budget line target stops one line. */
const lineEdit = (ref: string, budgetEntryId: string) => ({
  ref,
  kind: "retirement_plan" as const,
  action: "edit" as const,
  fields: { target: { kind: "budget", lineSettings: [{ budgetEntryId, status: "stops" }] } },
});

interface ProfileRow {
  firstName: string | null;
  housingStatus: string | null;
  monthlyHousingCost: number | null;
  hasMortgage: boolean;
  mortgageType: string;
  propertyOwnershipShare: number;
  hasRentalIncome: boolean;
  rentalIncomeMonthly: number | null;
  secondIncomeMonthly: number | null;
  monthlyOtherOutgoings: number | null;
  netWorthCountsProperty: boolean;
  annualSalary: number | null;
  monthlyTakeHome: number | null;
  pensionPercent: number | null;
  taxRegion: string | null;
  plans: string | null;
  birthYear: number | null;
  updatedAt: Date;
}

interface PlanRow {
  retirementAge: number | null;
  planToAge: number | null;
  target: unknown;
  excludedAccountIds: Array<string>;
  growthRates: { lower: number; middle: number; higher: number };
  inflationRate: number;
  updatedAt: Date;
}

const step = (fromAge: number) => ({ fromAge, yearlyAmount: 20_000 });

const account = (target: { id: string; updatedAt: Date }, fields?: JsonObject) => ({
  ref: "a",
  kind: "account" as const,
  action: fields ? ("edit" as const) : ("delete" as const),
  targetId: target.id,
  version: etagFor(target.updatedAt),
  ...(fields && { fields }),
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "agent change sets over the retirement plan and the profile's financial details (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;
    let retirement: RetirementService;

    const insert = async (name: string, type: string, userId = OWNER_ID) => {
      const [row]: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, $2, $3, 0, 'GBP') RETURNING id, updated_at AS "updatedAt"`,
        [userId, name, type],
      );
      return must(row, "account");
    };
    const insertGoal = async (accountId: string, label: string | null, amount: number | null) => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO account_goals (user_id, account_id, label, target_amount)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [OWNER_ID, accountId, label, amount],
      );
      return must(row, "goal").id;
    };
    const savedProfile = () => ds.getRepository(UserProfile).findOneByOrFail({ userId: OWNER_ID });
    const retirementRow = () =>
      ds.getRepository(RetirementPlan).findOneByOrFail({ userId: OWNER_ID });

    /** A student loan account with no plan yet, as the account form leaves one. */
    const insertLoan = async () => {
      const [row]: Array<{ id: string; updatedAt: Date }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency, created_at)
         VALUES ($1, 'Loan', 'Loan', -1000, 'GBP', now() - interval '40 days')
         RETURNING id, updated_at AS "updatedAt"`,
        [OWNER_ID],
      );
      return must(row, "loan");
    };

    /** An account of the user's own, as the account form saves one. */
    const insertAccount = async (userId: string, name: string) => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO accounts (user_id, name, type, balance, currency)
         VALUES ($1, $2, 'Pension', 1000, 'GBP') RETURNING id`,
        [userId, name],
      );
      return must(row, "account").id;
    };

    /** A budget line of the user's own. */
    const insertLine = async (
      userId: string,
      name: string,
      category = "groceries",
      isIncome = false,
    ) => {
      const [row]: Array<{ id: string }> = await ds.query(
        `INSERT INTO budget_entries (user_id, category, name, amount, is_income)
         VALUES ($1, $2, $3, 300, $4) RETURNING id`,
        [userId, category, name, isIncome],
      );
      return must(row, "budget line").id;
    };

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
      retirement = new RetirementService(ds.getRepository(RetirementPlan));
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const stage = (key: string, changes: StageChangesInput["changes"], now: Date) =>
      svc.stageChanges(OWNER_ID, { idempotencyKey: key, changes }, now);

    /** A profile edit and the account edit that gives the profile a student loan plan. */
    const stageBoth = async (key: string, profileFields: JsonObject) => {
      const loan = await insertLoan();
      const now = new Date();
      const staged = await stage(
        key,
        [
          // Staged first, but the profile change is applied after it (commitOrder).
          { ref: "p", kind: "profile_finance", action: "edit", fields: profileFields },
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
      return { staged, now };
    };

    const insertProfile = async (userId: string, plans: string | null = "PLAN_2") => {
      const [row]: Array<{ updatedAt: Date }> = await ds.query(
        `INSERT INTO user_profiles (user_id, first_name, employment_type, annual_salary,
                                    monthly_take_home, pension_percent, tax_region,
                                    student_loan_plans, birth_year, updated_at)
         VALUES ($1, 'Ada', 'employed', 42000, 2700, 5, 'ENGLAND', $2, 1988,
                 date_trunc('milliseconds', now()) - interval '1 day')
         RETURNING updated_at AS "updatedAt"`,
        [userId, plans],
      );
      return must(row, "inserted profile");
    };

    const profile = async (userId = OWNER_ID): Promise<ProfileRow> => {
      const rows: Array<ProfileRow> = await ds.query(
        `SELECT first_name AS "firstName", housing_status AS "housingStatus",
                monthly_housing_cost::float AS "monthlyHousingCost", has_mortgage AS "hasMortgage",
                mortgage_type AS "mortgageType",
                property_ownership_share::float AS "propertyOwnershipShare",
                has_rental_income AS "hasRentalIncome",
                rental_income_monthly::float AS "rentalIncomeMonthly",
                second_income_monthly::float AS "secondIncomeMonthly",
                monthly_other_outgoings::float AS "monthlyOtherOutgoings",
                net_worth_counts_property AS "netWorthCountsProperty",
                annual_salary::float AS "annualSalary",
                monthly_take_home::float AS "monthlyTakeHome",
                pension_percent::float AS "pensionPercent", tax_region AS "taxRegion",
                student_loan_plans AS plans, birth_year AS "birthYear", updated_at AS "updatedAt"
         FROM user_profiles WHERE user_id = $1`,
        [userId],
      );
      return must(rows[0], "profile");
    };

    /** A change made outside the change set (Settings), a little after the commit. */
    const outsideProfileEdit = (sql: string) =>
      ds.query(
        `UPDATE user_profiles SET ${sql}, updated_at = clock_timestamp() + interval '5 ms'
         WHERE user_id = $1`,
        [OWNER_ID],
      );

    const plan = async (userId = OWNER_ID): Promise<PlanRow | undefined> => {
      const rows: Array<PlanRow> = await ds.query(
        `SELECT retirement_age AS "retirementAge", plan_to_age AS "planToAge", target,
                excluded_account_ids AS "excludedAccountIds", growth_rates AS "growthRates", inflation_rate::float AS "inflationRate",
                updated_at AS "updatedAt"
         FROM retirement_plans WHERE user_id = $1`,
        [userId],
      );
      return rows[0];
    };

    const payHistory = async (): Promise<Array<{ month: string | null; amount: number }>> =>
      ds.query(
        `SELECT to_char(start_month, 'YYYY-MM') AS month, amount::float AS amount
           FROM pay_history WHERE user_id = $1 ORDER BY start_month NULLS FIRST`,
        [OWNER_ID],
      );

    describe("profile_finance", () => {
      it("previews, commits and undoes a salary edit, the take-home figure it clears included", async () => {
        const now = new Date();
        const saved = await insertProfile(OWNER_ID);
        const staged = await stage(
          "pf-salary",
          [
            {
              ref: "p",
              kind: "profile_finance",
              action: "edit",
              version: etagFor(saved.updatedAt),
              fields: { annualSalary: 48_000, taxRegion: "SCOTLAND" },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        // Nothing is saved at staging.
        expect(await profile()).toMatchObject({ annualSalary: 42_000, taxRegion: "ENGLAND" });

        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({
          status: "ready",
          title: "Your details",
          fields: [
            { name: "annualSalary", before: 42_000, after: 48_000, format: "money" },
            { name: "monthlyTakeHome", before: 2700, after: null, format: "money" },
            { name: "taxRegion", before: "ENGLAND", after: "SCOTLAND", format: "text" },
          ],
        });

        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now);
        // A saved salary always wins: the form's write clears the take-home figure.
        expect(await profile()).toMatchObject({
          annualSalary: 48_000,
          monthlyTakeHome: null,
          taxRegion: "SCOTLAND",
          firstName: "Ada",
        });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await profile()).toMatchObject({
          annualSalary: 42_000,
          monthlyTakeHome: 2700,
          taxRegion: "ENGLAND",
          pensionPercent: 5,
          firstName: "Ada",
        });
      });

      describe("the month a new amount of pay began", () => {
        const now = new Date("2026-05-15T12:00:00Z");
        const paidFrom = async (key: string, fields: JsonObject) =>
          stage(
            key,
            [{ ...profileEdit("p", fields), version: etagFor((await profile()).updatedAt) }],
            now,
          );

        it("previews, commits and undoes a salary paid from an earlier month", async () => {
          await insertProfile(OWNER_ID);
          const staged = await paidFrom("pf-paid-from", {
            annualSalary: 48_000,
            payPaidFrom: "2026-03",
          });
          expect(staged.changeErrors).toEqual([]);
          const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
          expect(preview.changes[0]).toMatchObject({ status: "ready" });
          expect(preview.changes[0]?.fields.at(-1)).toEqual({
            name: "payPaidFrom",
            before: null,
            after: "March 2026",
            format: "text",
          });
          await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now);
          expect(await payHistory()).toEqual([
            { month: null, amount: 42_000 },
            { month: "2026-03", amount: 48_000 },
          ]);
          await svc.revert(OWNER_ID, staged.batchId, now);
          expect(await profile()).toMatchObject({ annualSalary: 42_000, monthlyTakeHome: 2700 });
          expect(await payHistory()).toEqual([]);
        });

        it.each([
          ["next month", { annualSalary: 48_000, payPaidFrom: "2027-02" }],
          ["pay that stays the same", { annualSalary: 42_000, payPaidFrom: "2026-03" }],
          ["no pay at all", { pensionPercent: 6, payPaidFrom: "2026-03" }],
          ["pay that is cleared", { annualSalary: null, payPaidFrom: "2026-03" }],
        ])("refuses it with %s", async (_name, fields) => {
          await insertProfile(OWNER_ID);
          expect((await paidFrom("pf-refused", fields)).changeErrors).toEqual([
            { ref: "p", code: "invalid_fields", field: "payPaidFrom" },
          ]);
        });

        it.each([
          ["the last pay began later", 42_000, "2026-03"],
          ["the last pay was the same amount", 48_000, "2026-05"],
        ])("tells the person, never the app, that %s", async (_name, amount, payPaidFrom) => {
          await insertProfile(OWNER_ID);
          await ds.query(
            `INSERT INTO pay_history (user_id, start_month, kind, amount)
             VALUES ($1, '2026-04-01', 'salary', $2)`,
            [OWNER_ID, amount],
          );
          const staged = await paidFrom("pf-moved", { annualSalary: 48_000, payPaidFrom });
          expect(staged.changeErrors).toEqual([]);
          const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
          expect(preview.changes[0]).toMatchObject({ status: "conflict", code: "invalid_fields" });
          await expect(
            svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now),
          ).rejects.toThrow(ConflictException);
          expect((await profile()).annualSalary).toBe(42_000);
        });
      });

      it("refuses names, email, picture and preferences at staging, naming the field, and writes nothing", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const staged = await stage(
          "pf-forbidden",
          [
            { ref: "n", kind: "profile_finance", action: "edit", fields: { firstName: "Eve" } },
            {
              ref: "a",
              kind: "profile_finance",
              action: "edit",
              fields: { avatarUrl: "data:image/png;base64,AAAA" },
            },
            {
              ref: "o",
              kind: "profile_finance",
              action: "edit",
              fields: { onboardingCompleted: false },
            },
            {
              ref: "e",
              kind: "profile_finance",
              action: "edit",
              fields: { email: "eve@example.test" },
            },
            {
              ref: "t",
              kind: "profile_finance",
              action: "edit",
              targetId: "00000000-0000-4000-8000-000000000001",
              fields: { annualSalary: 1 },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "n", code: "invalid_fields", field: "firstName" },
          { ref: "a", code: "invalid_fields", field: "avatarUrl" },
          { ref: "o", code: "invalid_fields", field: "onboardingCompleted" },
          // Not a profile field at all: the caller's key is never echoed.
          { ref: "e", code: "unknown_field" },
          // A singleton is the caller's own: an id from the agent is never read.
          { ref: "t", code: "unknown_field" },
        ]);
        expect(staged.counts.changes).toMatchObject({ edit: 0 });
        expect((await profile()).firstName).toBe("Ada");
      });

      it("commits and undoes the housing, mortgage and income inputs together, by the form's rules", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        await ds.query(
          `UPDATE user_profiles SET housing_status = 'renting', monthly_housing_cost = 950
           WHERE user_id = $1`,
          [OWNER_ID],
        );
        const version = etagFor((await profile()).updatedAt);
        const staged = await stage(
          "pf-housing",
          [
            {
              ref: "p",
              kind: "profile_finance",
              action: "edit",
              version,
              fields: {
                housingStatus: "mortgage",
                monthlyHousingCost: 1200,
                hasMortgage: true,
                propertyOwnershipShare: 50,
                hasRentalIncome: true,
                rentalIncomeMonthly: 650,
                secondIncomeMonthly: 300,
                monthlyOtherOutgoings: 900,
              },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]?.fields).toContainEqual({
          name: "housingStatus",
          before: "renting",
          after: "mortgage",
          format: "text",
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now);
        expect(await profile()).toMatchObject({
          housingStatus: "mortgage",
          monthlyHousingCost: 1200,
          hasMortgage: true,
          // Never changed: the mortgage account holds the repayment type.
          mortgageType: "repayment",
          propertyOwnershipShare: 50,
          hasRentalIncome: true,
          rentalIncomeMonthly: 650,
          secondIncomeMonthly: 300,
          monthlyOtherOutgoings: 900,
          firstName: "Ada",
        });
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await profile()).toMatchObject({
          housingStatus: "renting",
          monthlyHousingCost: 950,
          hasMortgage: false,
          mortgageType: "repayment",
          propertyOwnershipShare: 100,
          hasRentalIncome: false,
          rentalIncomeMonthly: null,
          secondIncomeMonthly: null,
          monthlyOtherOutgoings: null,
        });
      });

      it("refuses at staging what the forms never save together, and the net worth choices", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        await ds.query(`UPDATE user_profiles SET housing_status = 'renting' WHERE user_id = $1`, [
          OWNER_ID,
        ]);
        const staged = await stage(
          "pf-cross",
          [
            profileEdit("move", { housingStatus: "mortgage", hasMortgage: true }),
            profileEdit("owned", { housingStatus: "own_outright", monthlyHousingCost: 400 }),
            profileEdit("paying", { housingStatus: "mortgage", monthlyHousingCost: 1200 }),
            profileEdit("type", { mortgageType: "interest-only" }),
            profileEdit("rent", { rentalIncomeMonthly: 650 }),
            profileEdit("share", { propertyOwnershipShare: 0 }),
            profileEdit("worth", { netWorthCountsProperty: false }),
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "move", code: "invalid_fields", field: "monthlyHousingCost" },
          { ref: "owned", code: "invalid_fields", field: "monthlyHousingCost" },
          { ref: "paying", code: "invalid_fields", field: "hasMortgage" },
          { ref: "type", code: "invalid_fields", field: "mortgageType" },
          { ref: "rent", code: "invalid_fields", field: "rentalIncomeMonthly" },
          { ref: "share", code: "invalid_fields", field: "propertyOwnershipShare" },
          { ref: "worth", code: "invalid_fields", field: "netWorthCountsProperty" },
        ]);
        expect(await profile()).toMatchObject({
          housingStatus: "renting",
          hasMortgage: false,
          netWorthCountsProperty: true,
        });
      });

      it("keeps a profile changed outside the change set after the commit when undone", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const staged = await stage(
          "pf-outside",
          [{ ref: "p", kind: "profile_finance", action: "edit", fields: { pensionPercent: 8 } }],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now);
        await outsideProfileEdit("pension_percent = 6");
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect((await profile()).pensionPercent).toBe(6);
      });

      it("conflicts and writes nothing when the profile changed after staging", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const staged = await stage(
          "pf-stale",
          [{ ref: "p", kind: "profile_finance", action: "edit", fields: { pensionPercent: 8 } }],
          now,
        );
        await outsideProfileEdit("birth_year = 1990");
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({ status: "conflict", code: "stale_target" });
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          conflicts: [{ ref: "p", code: "stale_target" }],
        });
        expect(await profile()).toMatchObject({ pensionPercent: 5, birthYear: 1990 });
      });

      it("refuses another user's preview, commit and undo, and never touches their profile", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        await insertProfile(OTHER_ID);
        const staged = await stage(
          "pf-another-user",
          [{ ref: "p", kind: "profile_finance", action: "edit", fields: { annualSalary: 1 } }],
          now,
        );
        await expect(svc.preview(OTHER_ID, staged.batchId, {}, now)).rejects.toThrow(
          NotFoundException,
        );
        await expect(
          svc.commit(OTHER_ID, staged.batchId, { version: 1, rows: ["p"] }, now),
        ).rejects.toThrow(NotFoundException);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now);
        await expect(svc.revert(OTHER_ID, staged.batchId, now)).rejects.toThrow(NotFoundException);
        expect((await profile(OWNER_ID)).annualSalary).toBe(1);
        expect((await profile(OTHER_ID)).annualSalary).toBe(42_000);
      });

      it("refuses an edit before the user has a profile", async () => {
        const staged = await stage(
          "pf-no-profile",
          [{ ref: "p", kind: "profile_finance", action: "edit", fields: { annualSalary: 1 } }],
          new Date(),
        );
        expect(staged.changeErrors).toEqual([{ ref: "p", code: "target_not_found" }]);
      });
    });

    describe("student loan plans written by an account edit and a profile edit", () => {
      it("commits both when the account edit gives the profile its plan, and undoes both", async () => {
        await insertProfile(OWNER_ID, null);
        const { staged, now } = await stageBoth("plans-both", { annualSalary: 50_000 });
        // Without the account edit's move, the profile edit would be a conflict here.
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p", "e"] }, now);
        expect(await profile()).toMatchObject({ plans: "PLAN_2", annualSalary: 50_000 });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 2, removed: 0, kept: 0 });
        expect(await profile()).toMatchObject({ plans: null, annualSalary: 42_000 });
      });

      it("undoes a profile edit of the plans that followed the account's plan, back to none", async () => {
        await insertProfile(OWNER_ID, null);
        const { staged, now } = await stageBoth("plans-overwrite", {
          studentLoanPlans: ["PLAN_2", "POSTGRAD"],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p", "e"] }, now);
        expect((await profile()).plans).toBe("PLAN_2,POSTGRAD");

        await svc.revert(OWNER_ID, staged.batchId, now);
        // The profile edit puts back the account's plan (the value just before it), and the
        // account edit's undo then takes that out: the plans are as before the commit.
        expect((await profile()).plans).toBeNull();
      });

      it("puts back the account's plan when the account edit itself is kept on undo", async () => {
        await insertProfile(OWNER_ID, null);
        const { staged, now } = await stageBoth("plans-account-kept", {
          studentLoanPlans: ["POSTGRAD"],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p", "e"] }, now);
        // The user edits the loan account after the commit: its edit stays, plan and all.
        await ds.query(
          `UPDATE accounts SET interest_rate = 6.25, updated_at = clock_timestamp() + interval '5 ms'
           WHERE user_id = $1`,
          [OWNER_ID],
        );
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 1 });
        // The profile goes back to just before its own edit: the plan the kept account edit gave
        // it, not the "not answered" it had when the change set was staged.
        expect((await profile()).plans).toBe("PLAN_2");
      });

      it("keeps plans the user saved in Settings after the commit", async () => {
        await insertProfile(OWNER_ID, null);
        const { staged, now } = await stageBoth("plans-outside", { annualSalary: 50_000 });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p", "e"] }, now);
        await outsideProfileEdit("student_loan_plans = 'PLAN_1'");

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        // The profile changed since: its edit is kept; the account goes back, the user's plan stays.
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 1 });
        expect(await profile()).toMatchObject({ plans: "PLAN_1", annualSalary: 50_000 });
      });

      it("commits the profile edit alone when the account edit is not ticked", async () => {
        await insertProfile(OWNER_ID, null);
        const { staged, now } = await stageBoth("plans-profile-only", {
          studentLoanPlans: [],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["p"] }, now);
        // An empty list is "no student loan", stored as ''.
        expect((await profile()).plans).toBe("");
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect((await profile()).plans).toBeNull();
      });
    });

    describe("retirement_plan", () => {
      it("creates a plan never saved before, and undoes back to no saved plan", async () => {
        const now = new Date();
        const staged = await stage(
          "rp-absent",
          [
            {
              ref: "r",
              kind: "retirement_plan",
              action: "edit",
              version: ABSENT,
              fields: {
                retirementAge: 66,
                planToAge: 92,
                target: { kind: "typed", yearlyAmount: 24_000 },
              },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({
          status: "ready",
          title: "Retirement plan",
          fields: [
            { name: "retirementAge", before: null, after: 66, format: "number" },
            { name: "planToAge", before: null, after: 92, format: "number" },
            { name: "targetYearlyAmount", before: null, after: 24_000, format: "money" },
          ],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        expect(await plan()).toMatchObject({
          retirementAge: 66,
          planToAge: 92,
          target: { kind: "typed", yearlyAmount: 24_000 },
          // The default plan under the edited fields.
          growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
          inflationRate: 0.02,
        });

        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await plan()).toBeUndefined();
        expect((await retirement.getPlan(OWNER_ID)).updatedAt).toBeNull();
      });

      it("edits a saved plan through the form's write and undoes it exactly, budget target included", async () => {
        const now = new Date();
        const lineSettings = [
          { budgetEntryId: "00000000-0000-4000-8000-0000000000aa", status: "stops" as const },
        ];
        const saved = await retirement.upsertPlan(OWNER_ID, {
          retirementAge: 65,
          planToAge: 90,
          target: { kind: "budget", lineSettings },
        });
        const staged = await stage(
          "rp-saved-edit",
          [
            {
              ref: "r",
              kind: "retirement_plan",
              action: "edit",
              version: etagFor(must(saved.updatedAt, "version")),
              fields: {
                retirementAge: 67,
                target: { kind: "typed", yearlyAmount: 30_000 },
                growthRates: { lower: 0.01, middle: 0.04, higher: 0.07 },
                inflationRate: 0.025,
              },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        expect(await plan()).toMatchObject({
          retirementAge: 67,
          planToAge: 90,
          target: { kind: "typed", yearlyAmount: 30_000 },
          growthRates: { lower: 0.01, middle: 0.04, higher: 0.07 },
          inflationRate: 0.025,
        });
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await plan()).toMatchObject({
          retirementAge: 65,
          planToAge: 90,
          target: { kind: "budget", lineSettings },
          growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 },
          inflationRate: 0.02,
        });
      });

      it("refuses at staging the ages out of order, another user's records and what the form does not show", async () => {
        const now = new Date();
        await retirement.upsertPlan(OWNER_ID, { retirementAge: 65, planToAge: 90 });
        const theirAccount = await insertAccount(OTHER_ID, "Their pension");
        const theirLine = await insertLine(OTHER_ID, "Their food");
        const income = await insertLine(OWNER_ID, "Side work", "income", true);
        const rent = await insertLine(OWNER_ID, "Rent", "housing");
        const staged = await stage(
          "rp-refused",
          [
            { ref: "age", kind: "retirement_plan", action: "edit", fields: { retirementAge: 90 } },
            {
              ref: "acc",
              kind: "retirement_plan",
              action: "edit",
              fields: { excludedAccountIds: [theirAccount] },
            },
            lineEdit("theirs", theirLine),
            lineEdit("income", income),
            lineEdit("rent", rent),
            {
              ref: "changes",
              kind: "retirement_plan",
              action: "edit",
              fields: {
                target: {
                  kind: "budget",
                  lineSettings: [
                    { budgetEntryId: rent, status: { kind: "changes", monthlyAmount: 100 } },
                  ],
                },
              },
            },
            {
              ref: "housing",
              kind: "retirement_plan",
              action: "edit",
              fields: { housingOverride: { kind: "own-outright" } },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([
          { ref: "age", code: "invalid_fields", field: "planToAge" },
          { ref: "acc", code: "invalid_fields", field: "excludedAccountIds" },
          { ref: "theirs", code: "invalid_fields", field: "target" },
          { ref: "income", code: "invalid_fields", field: "target" },
          { ref: "rent", code: "invalid_fields", field: "target" },
          { ref: "changes", code: "invalid_fields", field: "target" },
          { ref: "housing", code: "invalid_fields", field: "housingOverride" },
        ]);
        expect((await plan())?.excludedAccountIds).toEqual([]);
      });

      it("previews, commits and undoes the accounts left out and a budget line target, by name", async () => {
        const now = new Date();
        const isa = await insertAccount(OWNER_ID, "Cash ISA");
        const pension = await insertAccount(OWNER_ID, "Old pension");
        const food = await insertLine(OWNER_ID, "Food shop");
        const gym = await insertLine(OWNER_ID, "Gym", "leisure");
        const saved = await retirement.upsertPlan(OWNER_ID, {
          retirementAge: 65,
          planToAge: 90,
          target: { kind: "typed", yearlyAmount: 24_000 },
          excludedAccountIds: [isa],
        });
        const staged = await stage(
          "rp-records",
          [
            {
              ref: "r",
              kind: "retirement_plan",
              action: "edit",
              version: etagFor(must(saved.updatedAt, "version")),
              fields: {
                target: {
                  kind: "budget",
                  lineSettings: [
                    { budgetEntryId: food, status: "continues" },
                    { budgetEntryId: gym, status: "stops" },
                  ],
                },
                excludedAccountIds: [pension, isa],
              },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({
          status: "ready",
          fields: [
            { name: "targetFrom", before: "typed", after: "budget", format: "text" },
            { name: "targetYearlyAmount", before: 24_000, after: null, format: "money" },
            { name: "targetStoppingLines", before: null, after: "Gym", format: "text" },
            {
              name: "excludedAccounts",
              before: "Cash ISA",
              after: "Cash ISA\nOld pension",
              format: "text",
            },
          ],
        });
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        expect(await plan()).toMatchObject({
          target: {
            kind: "budget",
            lineSettings: [
              { budgetEntryId: food, status: "continues" },
              { budgetEntryId: gym, status: "stops" },
            ],
          },
          excludedAccountIds: [pension, isa],
        });
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 1, removed: 0, kept: 0 });
        expect(await plan()).toMatchObject({
          target: { kind: "typed", yearlyAmount: 24_000 },
          excludedAccountIds: [isa],
          retirementAge: 65,
        });
      });

      it("saves spending by age and final salary pensions, each behind its area, and undoes both", async () => {
        const now = new Date();
        const scheme = {
          fromAge: 65,
          yearlyAmount: 9000.5,
          risesWithPrices: true,
          paidFromSalary: true,
        };
        const saved = await retirement.upsertPlan(OWNER_ID, {
          retirementAge: 65,
          planToAge: 90,
          spendingSteps: [step(75)],
        });
        const planEdit = (ref: string, fields: JsonObject) => ({
          ref,
          kind: "retirement_plan" as const,
          action: "edit" as const,
          version: etagFor(must(saved.updatedAt, "version")),
          fields,
        });
        const refused = await stage(
          "rp-ages-refused",
          [
            planEdit("early", { spendingSteps: [step(65)] }),
            planEdit("moved", { planToAge: 80, spendingSteps: [step(80)] }),
            planEdit("same", { spendingSteps: [step(75)] }),
          ],
          now,
        );
        expect(refused.changeErrors).toEqual([
          { ref: "early", code: "invalid_fields", field: "spendingSteps" },
          { ref: "moved", code: "invalid_fields", field: "spendingSteps" },
          { ref: "same", code: "no_change" },
        ]);

        const change = planEdit("r", {
          spendingSteps: [step(75), step(82)],
          finalSalaryPensions: [scheme, { ...scheme, paidFromSalary: false }],
        });
        const stepsOff = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          new FakeFeatureStates(new Set(["retirementSpendingByAge"])),
          allowAllPlanService(),
        );
        const closed = { response: { code: "feature_disabled" } };
        await expect(
          stepsOff.stageChanges(
            OWNER_ID,
            { idempotencyKey: "rp-ages-off", changes: [change] },
            now,
          ),
        ).rejects.toMatchObject(closed);
        for (const [at, spendingSteps] of [[], [step(75)]].entries()) {
          await expect(
            stepsOff.stageChanges(
              OWNER_ID,
              { idempotencyKey: `rp-steps-off-${at}`, changes: [planEdit("c", { spendingSteps })] },
              now,
            ),
          ).rejects.toMatchObject(closed);
        }

        const staged = await stage("rp-ages-saved", [change], now);
        expect(staged.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]?.fields).toEqual([
          {
            name: "spendingSteps",
            before: "£20,000.00 a year from age 75",
            after: "£20,000.00 a year from age 75\n£20,000.00 a year from age 82",
            format: "text",
          },
          {
            name: "finalSalaryPensions",
            before: null,
            after:
              "£9,000.50 a year from age 65 (goes up with prices, paid into from salary)\n£9,000.50 a year from age 65 (goes up with prices)",
            format: "text",
          },
        ]);
        const pick = { version: 1, rows: ["r"] };
        await expect(stepsOff.commit(OWNER_ID, staged.batchId, pick, now)).rejects.toMatchObject(
          closed,
        );
        await svc.commit(OWNER_ID, staged.batchId, pick, now);
        expect(await retirementRow()).toMatchObject(change.fields);
        await svc.revert(OWNER_ID, staged.batchId, now);
        expect(await retirementRow()).toMatchObject({
          spendingSteps: [step(75)],
          finalSalaryPensions: [],
        });
      });

      it("conflicts when a plan is first saved after staging against none, writing nothing", async () => {
        const now = new Date();
        const staged = await stage(
          "rp-first-save-race",
          [{ ref: "r", kind: "retirement_plan", action: "edit", fields: { retirementAge: 66 } }],
          now,
        );
        await retirement.upsertPlan(OWNER_ID, { retirementAge: 60 });
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          conflicts: [{ ref: "r", code: "stale_target" }],
        });
        expect((await plan())?.retirementAge).toBe(60);
      });

      it("keeps a plan the user saved after the commit when the change set is undone", async () => {
        const now = new Date();
        const saved = await retirement.upsertPlan(OWNER_ID, { retirementAge: 65 });
        const staged = await stage(
          "rp-outside",
          [
            {
              ref: "r",
              kind: "retirement_plan",
              action: "edit",
              version: etagFor(must(saved.updatedAt, "version")),
              fields: { retirementAge: 67 },
            },
          ],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        await new Promise((resolve) => {
          setTimeout(resolve, 5);
        });
        await retirement.upsertPlan(OWNER_ID, { planToAge: 95 });
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(await plan()).toMatchObject({ retirementAge: 67, planToAge: 95 });
      });

      it("keeps a plan the change set created when the user saved it since, on undo", async () => {
        const now = new Date();
        const staged = await stage(
          "rp-created-then-saved",
          [{ ref: "r", kind: "retirement_plan", action: "edit", fields: { retirementAge: 66 } }],
          now,
        );
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        await new Promise((resolve) => {
          setTimeout(resolve, 5);
        });
        // The user saves the plan the commit created: the undo must not delete their save.
        await retirement.upsertPlan(OWNER_ID, { planToAge: 95 });
        const reverted = await svc.revert(OWNER_ID, staged.batchId, now);
        expect(reverted.revert).toEqual({ restored: 0, removed: 0, kept: 1 });
        expect(await plan()).toMatchObject({ retirementAge: 66, planToAge: 95 });
      });

      it("leaves out only accounts the plan form lists, and rechecks them at review and commit", async () => {
        const now = new Date();
        const pension = await insertAccount(OWNER_ID, "Old pension");
        const [current]: Array<{ id: string }> = await ds.query(
          `INSERT INTO accounts (user_id, name, type, balance, currency)
           VALUES ($1, 'Everyday', 'Current', 500, 'GBP') RETURNING id`,
          [OWNER_ID],
        );
        const refused = await stage(
          "rp-current",
          [
            {
              ref: "r",
              kind: "retirement_plan",
              action: "edit",
              fields: { excludedAccountIds: [must(current, "current").id] },
            },
          ],
          now,
        );
        expect(refused.changeErrors).toEqual([
          { ref: "r", code: "account_not_countable", field: "excludedAccountIds" },
        ]);
        const staged = await stage(
          "rp-recheck",
          [
            {
              ref: "r",
              kind: "retirement_plan",
              action: "edit",
              fields: { retirementAge: 66, excludedAccountIds: [pension] },
            },
          ],
          now,
        );
        expect(staged.changeErrors).toEqual([]);
        // After staging, the pension becomes a current account in Flump.
        await ds.query(`UPDATE accounts SET type = 'Current' WHERE id = $1`, [pension]);
        const preview = await svc.preview(OWNER_ID, staged.batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({
          status: "conflict",
          code: "account_not_countable",
        });
        const error = await caught(
          svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now),
          ConflictException,
        );
        expect(error.getResponse()).toMatchObject({
          conflicts: [{ ref: "r", code: "account_not_countable" }],
        });
        expect(await plan()).toBeUndefined();
      });

      it("refuses another user's preview, commit and undo, and never touches their plan", async () => {
        const now = new Date();
        await retirement.upsertPlan(OTHER_ID, { retirementAge: 60 });
        const staged = await stage(
          "rp-another-user",
          [{ ref: "r", kind: "retirement_plan", action: "edit", fields: { retirementAge: 66 } }],
          now,
        );
        await expect(svc.preview(OTHER_ID, staged.batchId, {}, now)).rejects.toThrow(
          NotFoundException,
        );
        await expect(
          svc.commit(OTHER_ID, staged.batchId, { version: 1, rows: ["r"] }, now),
        ).rejects.toThrow(NotFoundException);
        await svc.commit(OWNER_ID, staged.batchId, { version: 1, rows: ["r"] }, now);
        await expect(svc.revert(OTHER_ID, staged.batchId, now)).rejects.toThrow(NotFoundException);
        expect((await plan(OWNER_ID))?.retirementAge).toBe(66);
        expect((await plan(OTHER_ID))?.retirementAge).toBe(60);
      });
    });

    describe("profile_finance: tax pot, Breathing room target and order of goals", () => {
      const closed = { response: { code: "feature_disabled" } };
      const pick = { version: 1, rows: ["p"] };

      it("saves all four, shows them by name, and undoes them exactly", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const saver = await insert("Tax saver", "Saving");
        const card = await insert("Card", "Credit Card");
        const goal = await insertGoal(saver.id, null, 900);
        const order: Array<GoalOrderEntry> = [
          { kind: "debt", id: card.id },
          { kind: "goal", id: goal },
        ];
        const fields = {
          taxPotAccountId: saver.id,
          taxPotPaymentsOnAccount: true,
          breathingRoomTargetMonths: 6,
          goalOrder: order,
        };
        const first = await stage("pf-choices-1", [profileEdit("p", fields)], now);
        expect(first.changeErrors).toEqual([]);
        const preview = await svc.preview(OWNER_ID, first.batchId, {}, now);
        expect(preview.changes[0]?.fields).toEqual([
          { name: "taxPotAccount", before: null, after: "Tax saver", format: "text" },
          { name: "taxPotPaymentsOnAccount", before: false, after: true, format: "text" },
          { name: "breathingRoomTargetMonths", before: null, after: 6, format: "number" },
          { name: "goalOrder", before: null, after: "1. Card\n2. Tax saver", format: "text" },
        ]);
        await svc.commit(OWNER_ID, first.batchId, pick, now);
        expect(await savedProfile()).toMatchObject(fields);
        await svc.revert(OWNER_ID, first.batchId, now);
        expect(await savedProfile()).toMatchObject({
          taxPotAccountId: null,
          taxPotPaymentsOnAccount: false,
          breathingRoomTargetMonths: null,
          goalOrder: null,
        });

        await ds.getRepository(UserProfile).update({ userId: OWNER_ID }, fields);
        const same = await stage("pf-choices-same", [profileEdit("p", { goalOrder: order })], now);
        expect(same.changeErrors).toEqual([{ ref: "p", code: "no_change" }]);
        const turned = { goalOrder: [...order].reverse(), taxPotAccountId: null };
        const second = await stage("pf-choices-2", [profileEdit("p", turned)], now);
        expect(second.changeErrors).toEqual([]);
        await svc.commit(OWNER_ID, second.batchId, pick, now);
        expect(await savedProfile()).toMatchObject(turned);
        await ds.query(`UPDATE accounts SET closed_on = '2026-01-01' WHERE id = $1`, [saver.id]);
        await svc.revert(OWNER_ID, second.batchId, now);
        expect(await savedProfile()).toMatchObject(fields);
      });

      it("refuses an account or goal that is not theirs, cannot be one, or went since", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const theirs = await insert("Not mine", "Saving", OTHER_ID);
        const fund = await insert("Fund", "Investment");
        const saver = await insert("Saver", "Saving");
        const vague = await insertGoal(saver.id, "No amount", null);
        const goal = await insertGoal(saver.id, "Holiday", 900);
        const errorOf = async (key: string, fields: JsonObject) => {
          const { batchId, changeErrors } = await stage(key, [profileEdit("p", fields)], now);
          await svc.discard(OWNER_ID, batchId, now);
          return changeErrors;
        };
        const pot = [{ ref: "p", code: "account_not_countable", field: "taxPotAccountId" }];
        const gone = [{ ref: "p", code: "target_not_found", field: "goalOrder" }];
        expect(await errorOf("pf-pot-theirs", { taxPotAccountId: theirs.id })).toEqual(pot);
        expect(await errorOf("pf-pot-fund", { taxPotAccountId: fund.id })).toEqual(pot);
        for (const [at, entry] of [
          { kind: "goal", id: vague },
          { kind: "debt", id: saver.id },
          { kind: "goal", id: saver.id },
        ].entries()) {
          expect(await errorOf(`pf-order-${at}`, { goalOrder: [entry] })).toEqual(gone);
        }
        const { batchId } = await stage(
          "pf-order-went",
          [profileEdit("p", { goalOrder: [{ kind: "goal", id: goal }] })],
          now,
        );
        await ds.query(`DELETE FROM account_goals WHERE id = $1`, [goal]);
        const preview = await svc.preview(OWNER_ID, batchId, {}, now);
        expect(preview.changes[0]).toMatchObject({ status: "conflict", code: "target_not_found" });
      });

      it("never saves the tax pot with a change to that account in the same set", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const saver = await insert("Saver", "Saving");
        const accountEdit = (fields: JsonObject) => ({
          ref: "a",
          kind: "account" as const,
          action: "edit" as const,
          targetId: saver.id,
          version: etagFor(saver.updatedAt),
          fields,
        });
        const choose = profileEdit("p", { taxPotAccountId: saver.id });
        const retyped = await stage(
          "pf-pot-retyped",
          [accountEdit({ type: "Investment" }), choose],
          now,
        );
        expect(retyped.changeErrors).toEqual([
          { ref: "p", code: "retyped_in_set", field: "taxPotAccountId" },
        ]);
        const closing = await stage("pf-pot-closed", [choose, accountEdit({ closed: true })], now);
        expect(closing.changeErrors).toEqual([{ ref: "a", code: "deleted_in_set" }]);
        await svc.discard(OWNER_ID, retyped.batchId, now);
        await svc.discard(OWNER_ID, closing.batchId, now);

        const next = await insert("Next", "Saving");
        await ds
          .getRepository(UserProfile)
          .update({ userId: OWNER_ID }, { taxPotAccountId: saver.id });
        const { fields: _fields, ...remove } = accountEdit({});
        const moved = await stage(
          "pf-pot-old-deleted",
          [{ ...remove, action: "delete" }, profileEdit("p", { taxPotAccountId: next.id })],
          now,
        );
        expect(moved.changeErrors).toEqual([
          { ref: "p", code: "retyped_in_set", field: "taxPotAccountId" },
        ]);
      });

      it("never saves an order with a change that takes one of it away", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const saver = await insert("Saver", "Saving");
        const card = await insert("Card", "Credit Card");
        const goal = await insertGoal(saver.id, "Holiday", 900);
        const inOrder = {
          debt: profileEdit("p", { goalOrder: [{ kind: "debt", id: card.id }] }),
          goal: profileEdit("p", { goalOrder: [{ kind: "goal", id: goal }] }),
        };
        const sets = [
          [account(card), inOrder.debt],
          [account(card, { closed: true }), inOrder.debt],
          [account(card, { type: "Saving" }), inOrder.debt],
          [account(saver), inOrder.goal],
        ];
        for (const [at, changes] of sets.entries()) {
          const { batchId, changeErrors } = await stage(`pf-order-lost-${at}`, changes, now);
          expect(changeErrors).toEqual([
            { ref: "p", code: "target_not_found", field: "goalOrder" },
          ]);
          await svc.discard(OWNER_ID, batchId, now);
        }
        const kept = await stage(
          "pf-order-kept",
          [account(card, { type: "Loan" }), inOrder.debt],
          now,
        );
        expect(kept.changeErrors).toEqual([]);
        await svc.discard(OWNER_ID, kept.batchId, now);
        const none = await stage("pf-order-none", [profileEdit("p", { goalOrder: [] })], now);
        expect(none.changeErrors).toEqual([{ ref: "p", code: "no_change" }]);
      });

      it("needs each area for a new choice, and Flump Plus to keep an order", async () => {
        const now = new Date();
        await insertProfile(OWNER_ID);
        const card = await insert("Card", "Credit Card");
        const fields = { goalOrder: [{ kind: "debt", id: card.id }] };
        const areasOff = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          new FakeFeatureStates(new Set(["goalsInOrder", "taxPot", "breathingRoomTarget"])),
          allowAllPlanService(),
        );
        const cases: ReadonlyArray<JsonObject> = [
          fields,
          { taxPotPaymentsOnAccount: true },
          { breathingRoomTargetMonths: 3 },
          { breathingRoomTargetMonths: null },
        ];
        for (const [at, sent] of cases.entries()) {
          await expect(
            areasOff.stageChanges(
              OWNER_ID,
              { idempotencyKey: `pf-area-off-${at}`, changes: [profileEdit("p", sent)] },
              now,
            ),
          ).rejects.toMatchObject(closed);
        }
        const { batchId } = await stage("pf-order-plus", [profileEdit("p", fields)], now);
        const noPlus = new ImportsService(
          ds,
          CHANGE_HANDLERS_FOR_TESTS,
          ALL_AREAS_ON,
          allowAllPlanService({
            requirePlus: async () => {
              throw new ForbiddenException({ code: "plus_required" });
            },
          }),
        );
        await expect(noPlus.commit(OWNER_ID, batchId, pick, now)).rejects.toMatchObject({
          response: { code: "plus_required" },
        });
        expect((await savedProfile()).goalOrder).toBeNull();
      });
    });
  },
);
