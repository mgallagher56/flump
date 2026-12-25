import { randomUUID } from "node:crypto";
import "reflect-metadata";
import { Logger } from "@nestjs/common";
import { DataSource, EntityManager } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { AccountDetail } from "../../entities/account-detail.entity";
import { Account } from "../../entities/account.entity";
import { AuditEvent } from "../../entities/audit-event.entity";
import { BankConnection } from "../../entities/bank-connection.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { Consent } from "../../entities/consent.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { FLUMP_USER_DATA } from "../../product/flump-user-data";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { countingRevenueCatCleanup, countingStripeCleanup } from "../../testing/billingDeps";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { emptyTables } from "../../testing/emptyTables";
import { must } from "../../testing/must";
import { countingReceiptCleanup } from "../../testing/receiptStoreDeps";
import { BankConsentBeforeErasure } from "../banking/bank-consent-before-erasure";
import type { BankConsentRevoker } from "../banking/bank-consent-revoker";
import { AccountDeletionService } from "../privacy/account-deletion.service";
import { UserProfileService } from "./user-profile.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "profile", String(Date.now())].join("_");
const OTHER = `${PERSON}_other`;
const EMAIL = ["person", "example.test"].join("@");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const RESET_REFUSED = {
  status: 503,
  message: "Password reset is unavailable. Please try again.",
};

const PAGES = ["accounts", "budget", "savings", "pension", "mortgage"];

const NEW_PROFILE = {
  userId: PERSON,
  currency: "GBP",
  country: "GB",
  employmentType: null,
  annualSalary: null,
  monthlyTakeHome: null,
  secondIncomeMonthly: null,
  hasRentalIncome: false,
  rentalIncomeMonthly: null,
  hasMortgage: false,
  propertyOwnershipShare: 100,
  pensionPercent: null,
  pensionEmployerPercent: null,
  isSalarySacrifice: null,
  setupChecklistCompletedSteps: [],
  onboardingCompleted: false,
};

const consent = (userId: string, kind: Consent["kind"]) => ({
  userId,
  kind,
  version: "v1",
  targetId: randomUUID(),
  withdrawnAt: null,
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "the profile as stored (real Postgres)",
  () => {
    let ds: DataSource;
    let identity: InMemoryIdentityAdapter;
    let revokeAll: ReturnType<typeof vi.fn<BankConsentRevoker["revokeAll"]>>;
    let warn: ReturnType<typeof vi.fn<(line: unknown) => void>>;
    let service: UserProfileService;

    const profiles = () => ds.getRepository(UserProfile);
    const stored = () => profiles().findOneByOrFail({ userId: PERSON });

    const addProfile = (fields: Partial<UserProfile> = {}) =>
      profiles().save(profiles().create({ userId: PERSON, ...fields }));

    const addAccount = (n: number, userId: string) =>
      ds.getRepository(Account).insert({
        id: uuid(n),
        userId,
        name: `Account ${n}`,
        type: "Saving",
        balance: 250,
      });

    const snapshots = () => ds.getRepository(AccountDetail).countBy({ userId: PERSON });

    const openConsents = (userId: string) =>
      ds
        .getRepository(Consent)
        .find({ where: { userId }, order: { kind: "ASC" } })
        .then((rows) => rows.map((row) => [row.kind, row.withdrawnAt === null]));

    const changeStep = async (step: string, completed: boolean) =>
      (await service.updateChecklist(PERSON, { step, completed })).setupChecklistCompletedSteps;

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
    });

    beforeEach(async () => {
      for (const table of [
        "user_profiles",
        "accounts",
        "budget_entries",
        "bank_connections",
        "consents",
      ]) {
        await ds.query(`DELETE FROM "${table}"`);
      }
      await emptyTables(ds, ["audit_events"]);
      identity = new InMemoryIdentityAdapter();
      revokeAll = vi.fn<BankConsentRevoker["revokeAll"]>().mockResolvedValue(undefined);
      warn = vi.fn<(line: unknown) => void>();
      vi.spyOn(Logger.prototype, "warn").mockImplementation(warn);
      vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
      service = new UserProfileService(
        profiles(),
        ds.getRepository(Account),
        ds.getRepository(AccountDetail),
        ds.getRepository(BankConnection),
        identity,
        ds,
        { revokeAll },
        new AccountDeletionService(
          ds,
          identity,
          new BankConsentBeforeErasure(ds, { revokeAll }),
          countingReceiptCleanup(),
          countingStripeCleanup(),
          countingRevenueCatCleanup(),
          FLUMP_USER_DATA,
        ),
        { requirePlus: async () => undefined },
        FLUMP_USER_DATA,
      );
      warn.mockClear();
    });

    afterEach(() => {
      vi.restoreAllMocks();
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    describe("reading", () => {
      it("finds the caller's own profile, with the email it was given", async () => {
        await addProfile({ userId: OTHER, firstName: "Olu" });
        expect(await service.findProfile(ds.manager, PERSON, EMAIL)).toBeNull();
        const { id } = await addProfile({ firstName: "Sam" });
        expect(await service.findProfile(ds.manager, PERSON, EMAIL)).toMatchObject({
          id,
          userId: PERSON,
          firstName: "Sam",
          email: EMAIL,
        });
        expect(await service.findProfile(ds.manager, PERSON)).toMatchObject({ id, email: null });
        expect(await service.findProfile(ds.manager, PERSON, "")).toMatchObject({ email: null });
      });

      it("creates the first profile with empty answers and the default pages", async () => {
        const view = await service.getProfile(PERSON, EMAIL);
        expect(await stored()).toMatchObject({
          ...NEW_PROFILE,
          firstName: null,
          lastName: null,
          avatarUrl: null,
          mortgageType: "repayment",
          isSalarySacrificeEmployerNi: false,
          enabledPages: PAGES,
          dashboardWidgets: PAGES,
          dashboardWidgetOrder: [],
          netWorthCountsProperty: true,
          netWorthCountsStudentLoan: false,
          netWorthCountsPension: false,
          partnerMode: false,
        });
        expect(view.email).toBe(EMAIL);
      });

      it("creates the same empty answers when the checklist is changed first", async () => {
        const view = await service.updateChecklist(PERSON, { dismissed: true });
        expect(await stored()).toMatchObject({ ...NEW_PROFILE, setupChecklistDismissed: true });
        expect(view.email).toBeNull();
      });
    });

    describe("updating", () => {
      it("refuses a version for a profile that does not exist, and creates none", async () => {
        await expect(
          service.updateProfile(PERSON, { firstName: "Sam" }, EMAIL, new Date()),
        ).rejects.toMatchObject({ status: 412, response: { code: "precondition_failed" } });
        expect(await profiles().count()).toBe(0);
        expect(identity.updatedNames).toEqual([]);
      });

      it("takes the first snapshot once, when set-up is finished", async () => {
        await addProfile();
        await addAccount(1, PERSON);
        await service.updateProfile(PERSON, { employmentType: "employed" });
        expect(await snapshots()).toBe(0);
        await service.updateProfile(PERSON, { onboardingCompleted: true });
        expect(await snapshots()).toBe(1);
        await ds.getRepository(AccountDetail).delete({ userId: PERSON });
        await service.updateProfile(PERSON, { onboardingCompleted: true });
        expect(await snapshots()).toBe(0);
      });

      it("keeps the saved profile when the first snapshot fails", async () => {
        await addProfile();
        vi.spyOn(ds.getRepository(Account), "find").mockRejectedValue(new Error("read failed"));
        await expect(
          service.updateProfile(PERSON, { onboardingCompleted: true }),
        ).resolves.toMatchObject({ onboardingCompleted: true });
        expect(warn.mock.calls).toEqual([["First snapshot warning: Error (read failed)"]]);
        expect((await stored()).onboardingCompleted).toBe(true);
      });

      it.each([
        ["neither name", { employmentType: "employed" as const }, []],
        ["the first name", { firstName: "Ana" }, [["Ana", "Reid"]]],
        ["the last name", { lastName: "Cole" }, [["Sam", "Cole"]]],
        ["both cleared", { firstName: null, lastName: null }, [[undefined, undefined]]],
        ["both blank", { firstName: "", lastName: "" }, [["", ""]]],
      ])("tells the sign-in provider about a change of %s", async (_case, body, sent) => {
        await addProfile({ firstName: "Sam", lastName: "Reid" });
        await service.updateProfile(PERSON, body);
        expect(identity.updatedNames.map((name) => [name.firstName, name.lastName])).toEqual(sent);
      });

      it("keeps the new name when the sign-in provider does not answer", async () => {
        await addProfile({ firstName: "Sam" });
        vi.spyOn(identity, "updateName").mockRejectedValue(new Error("no answer"));
        await expect(service.updateProfile(PERSON, { firstName: "Ana" })).resolves.toMatchObject({
          firstName: "Ana",
        });
        expect(warn.mock.calls).toEqual([["Identity name sync warning: Error (no answer)"]]);
      });
    });

    describe("resetting", () => {
      it("answers in full, counts what went and closes only the reset consents", async () => {
        await addProfile({ firstName: "Sam", annualSalary: 40_000 });
        await addAccount(1, PERSON);
        await addAccount(2, OTHER);
        for (const month of [3, 1, 2]) {
          await ds.getRepository(AccountDetail).insert({
            accountId: uuid(1),
            userId: PERSON,
            year: 2026,
            month,
            value: 10,
            asOfDate: `2026-0${month}-28`,
          });
        }
        await ds.getRepository(BudgetEntry).insert([
          { userId: PERSON, category: "food", name: "Shop", amount: 1 },
          { userId: PERSON, category: "food", name: "Lunch", amount: 2 },
        ]);
        await ds
          .getRepository(Consent)
          .insert([
            consent(PERSON, "ai_access"),
            consent(PERSON, "bank_access"),
            consent(OTHER, "ai_access"),
            consent(OTHER, "bank_access"),
          ]);

        await expect(service.resetFinancialData(PERSON, EMAIL)).resolves.toMatchObject({
          success: true,
          message: "All financial data has been reset",
          profile: { firstName: "Sam", annualSalary: null, email: EMAIL },
        });

        expect(await openConsents(PERSON)).toEqual([
          ["ai_access", false],
          ["bank_access", false],
        ]);
        expect(await openConsents(OTHER)).toEqual([
          ["ai_access", true],
          ["bank_access", true],
        ]);
        expect(await ds.getRepository(Account).find()).toMatchObject([{ id: uuid(2) }]);
        expect(await ds.getRepository(AuditEvent).find()).toMatchObject([
          {
            userId: PERSON,
            action: "financial_data.reset",
            metadata: {
              removed: expect.arrayContaining([
                "accounts:1",
                "accountDetails:3",
                "budgetEntries:2",
                "transactions:0",
              ]),
            },
          },
        ]);
      });

      it("makes an empty profile for someone who had none, with no email", async () => {
        await expect(service.resetFinancialData(PERSON)).resolves.toMatchObject({
          profile: { userId: PERSON, hasResetFinancialData: true, email: null },
        });
        expect(await profiles().countBy({ userId: PERSON })).toBe(1);
      });

      it("asks the bank to end only the caller's connections, and goes on if it cannot", async () => {
        await ds.getRepository(BankConnection).insert([
          { id: uuid(61), userId: PERSON, institutionId: "monzo", authType: "oauth" },
          { id: uuid(62), userId: OTHER, institutionId: "starling", authType: "oauth" },
        ]);
        revokeAll.mockRejectedValue(new Error("provider down"));
        await expect(service.resetFinancialData(PERSON)).resolves.toMatchObject({ success: true });
        expect(revokeAll.mock.calls).toEqual([
          [PERSON, [{ id: uuid(61), institutionId: "monzo", authType: "oauth" }]],
        ]);
        expect(warn.mock.calls).toEqual([["Bank consent revoke warning: Error (provider down)"]]);
        expect(await ds.getRepository(BankConnection).find()).toMatchObject([{ id: uuid(62) }]);
      });
    });

    it("holds the profile row while a reset or a checklist change works on it", async () => {
      await addProfile();
      const read = vi.spyOn(EntityManager.prototype, "findOne");
      const readOrFail = vi.spyOn(EntityManager.prototype, "findOneOrFail");
      await service.resetFinancialData(PERSON);
      await service.updateChecklist(PERSON, { step: "budget", completed: true });
      expect(read).toHaveBeenCalledWith(UserProfile, {
        where: { userId: PERSON },
        lock: { mode: "pessimistic_write" },
      });
      expect(readOrFail).toHaveBeenCalledWith(UserProfile, {
        where: { userId: PERSON },
        lock: { mode: "for_no_key_update" },
      });
    });

    it("ticks a step once, keeps the order, and unticks only that step", async () => {
      await addProfile({ setupChecklistCompletedSteps: ["tax", "accounts"] });
      expect(await changeStep("budget", true)).toEqual(["tax", "accounts", "budget"]);
      expect(await changeStep("accounts", true)).toEqual(["tax", "accounts", "budget"]);
      expect(await changeStep("accounts", false)).toEqual(["tax", "budget"]);
    });

    describe("the password reset email", () => {
      it("goes to the address the sign-in provider holds", async () => {
        identity.emails.set(PERSON, EMAIL);
        await expect(service.sendPasswordReset(PERSON)).resolves.toEqual({ success: true });
        expect(identity.resetEmails).toEqual([EMAIL]);
        expect(warn).not.toHaveBeenCalled();
      });

      it("is refused without asking the provider when there is no user id", async () => {
        const lookup = vi.spyOn(identity, "getUserEmail");
        await expect(service.sendPasswordReset("")).rejects.toMatchObject(RESET_REFUSED);
        expect(lookup).not.toHaveBeenCalled();
      });

      it("is refused when the provider has no address", async () => {
        await expect(service.sendPasswordReset(PERSON)).rejects.toMatchObject(RESET_REFUSED);
        expect(warn.mock.calls).toEqual([["Password reset failed: email not resolved"]]);
      });

      it.each([
        [
          "an error with a code",
          Object.assign(new TypeError("x"), { code: "rate_limited" }),
          "TypeError (rate_limited)",
        ],
        ["an error with no code", new RangeError("x"), "RangeError"],
        ["an object with a code only", { code: 7 }, "Error (7)"],
        ["a string", "gone", "Error"],
        ["null", null, "Error"],
        ["undefined", undefined, "Error"],
      ])("says no more than the kind of failure for %s", async (_case, failure, said) => {
        vi.spyOn(identity, "getUserEmail").mockRejectedValue(failure);
        await expect(service.sendPasswordReset(PERSON)).rejects.toMatchObject(RESET_REFUSED);
        expect(warn.mock.calls).toEqual([[`Password reset failed: ${said}`]]);
      });
    });
  },
);
