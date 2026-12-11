import { PROFILE_FINANCE_FIELDS, UpdateProfileRequest } from "@flump/api-contract";
import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import { profileFinanceHandler } from "./profile-finance-change.handler";

const schema = profileFinanceHandler.editSchema;
/** An EntityManager with no methods, so any database call fails: these checks run in memory. */
const em: EntityManager = Object.create(null);

/** A profile's financial details as loadForStage keeps them. */
const prior: JsonObject = {
  birthYear: 1988,
  employmentType: "employed",
  annualSalary: 42_000,
  monthlyTakeHome: 2700,
  pensionPercent: 5,
  pensionEmployerPercent: 3,
  isSalarySacrifice: false,
  isSalarySacrificeEmployerNi: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_2"],
  monthlyHousingCost: 950,
};

const edit = (fields: unknown, before: JsonObject = prior) =>
  profileFinanceHandler.checkFields?.(em, "user-1", {
    action: "edit",
    targetId: "user-1",
    fields: schema?.parse(fields) ?? {},
    expected: new Date(),
    prior: before,
  });

describe("profile_finance schema: a strict pick of the form's own schema", () => {
  it("allows exactly the listed financial fields, each by the form's rules", () => {
    expect(schema?.safeParse({ annualSalary: 52_000, taxRegion: "SCOTLAND" }).success).toBe(true);
    expect(schema?.safeParse({ studentLoanPlans: [] }).success).toBe(true);
    // The form's own limits come with the pick: pension 0 to 100, a known region.
    expect(schema?.safeParse({ pensionPercent: 101 }).error?.issues[0]?.path).toEqual([
      "pensionPercent",
    ]);
    expect(schema?.safeParse({ taxRegion: "MARS" }).error?.issues[0]?.path).toEqual(["taxRegion"]);
  });

  it.each([
    ["firstName", "Ada"],
    ["lastName", "Lovelace"],
    ["avatarUrl", "https://example.test/a.png"],
    ["enabledPages", ["budget"]],
    ["dashboardWidgets", ["debt"]],
    ["phoneTabs", ["budget", "debt", "tax"]],
    ["quickActions", []],
    ["checkInDay", 3],
    ["onboardingCompleted", true],
    ["partnerMode", true],
    ["customBudgetCategories", ["Pets"]],
    ["netWorthCountsProperty", false],
    ["currency", "EUR"],
    ["country", "FR"],
    ["housingStatus", "renting"],
    ["hasMortgage", true],
  ])("refuses %s on its own key, never as an unknown key", (key, value) => {
    const issue = schema?.safeParse({ [key]: value }).error?.issues[0];
    expect(issue?.path).toEqual([key]);
    expect(issue?.code).not.toBe("unrecognized_keys");
  });

  it("refuses every profile field outside the allow-list, including any added later", () => {
    const refused = Object.keys(UpdateProfileRequest.shape).filter(
      (key) => !(PROFILE_FINANCE_FIELDS as ReadonlyArray<string>).includes(key),
    );
    // Hand count: UpdateProfileRequest has 35 keys (profile.ts), 11 of them allowed, so 24 refused.
    expect(refused).toHaveLength(24);
    for (const key of refused) {
      expect(schema?.safeParse({ [key]: null }).error?.issues[0]?.path).toEqual([key]);
    }
  });

  it("refuses a key that is no profile field at all as unknown", () => {
    expect(schema?.safeParse({ email: "a@b.test" }).error?.issues[0]?.code).toBe(
      "unrecognized_keys",
    );
  });
});

describe("profile_finance staging rules", () => {
  it("refuses the employer's National Insurance without salary sacrifice, on that field", async () => {
    expect(await edit({ isSalarySacrificeEmployerNi: true })).toEqual({
      field: "isSalarySacrificeEmployerNi",
    });
    // Unticking salary sacrifice while the employer's NI stays ticked: the same rule.
    expect(
      await edit(
        { isSalarySacrifice: false },
        { ...prior, isSalarySacrifice: true, isSalarySacrificeEmployerNi: true },
      ),
    ).toEqual({ field: "isSalarySacrificeEmployerNi" });
    expect(await edit({ isSalarySacrifice: true, isSalarySacrificeEmployerNi: true })).toBeNull();
  });

  it("leaves a pair saved before the rule alone when the edit does not touch it", async () => {
    const legacy = { ...prior, isSalarySacrifice: null, isSalarySacrificeEmployerNi: true };
    expect(await edit({ annualSalary: 45_000 }, legacy)).toBeNull();
  });

  it("refuses a year of birth after this year, and takes this year", async () => {
    const thisYear = new Date().getUTCFullYear();
    expect(await edit({ birthYear: thisYear + 1 })).toEqual({ field: "birthYear" });
    expect(await edit({ birthYear: thisYear })).toBeNull();
  });
});

describe("profile_finance undo snapshot", () => {
  it("keeps the values just before the write, the cleared take-home figure included", () => {
    const applied = {
      before: { ...prior, studentLoanPlans: ["PLAN_1"] },
      after: {
        ...prior,
        studentLoanPlans: ["PLAN_1"],
        annualSalary: 48_000,
        monthlyTakeHome: null,
      },
    };
    expect(profileFinanceHandler.editSnapshot(prior, { annualSalary: 48_000 }, applied)).toEqual({
      annualSalary: 42_000,
      monthlyTakeHome: 2700,
    });
  });

  it("takes the plans an earlier write of the same commit gave the profile, not the staged ones", () => {
    const applied = {
      before: { ...prior, studentLoanPlans: ["PLAN_1"] },
      after: { ...prior, studentLoanPlans: ["POSTGRAD"] },
    };
    expect(
      profileFinanceHandler.editSnapshot(prior, { studentLoanPlans: ["POSTGRAD"] }, applied),
    ).toEqual({ studentLoanPlans: ["PLAN_1"] });
  });
});

/** A staged edit as the review projects it. */
const change = (fields: JsonObject): StagedChange => ({
  ref: "p1",
  kind: "profile_finance",
  action: "edit",
  targetId: "user-1",
  baseEtag: "x",
  fields,
  prior,
});

describe("profile_finance review", () => {
  it("shows the edited fields, and the take-home figure a salary clears", () => {
    const view = profileFinanceHandler.project(change({ annualSalary: 48_000 }), prior);
    expect(view.title).toBe("Your details");
    expect(view.fields).toEqual([
      { name: "annualSalary", before: 42_000, after: 48_000, format: "money" },
      { name: "monthlyTakeHome", before: 2700, after: null, format: "money" },
    ]);
  });

  it("shows no take-home row when there is none to clear", () => {
    const view = profileFinanceHandler.project(change({ annualSalary: 48_000 }), {
      ...prior,
      monthlyTakeHome: null,
    });
    expect(view.fields.map((f) => f.name)).toEqual(["annualSalary"]);
  });

  it("writes plans as codes (NONE for no loan) and a year without a separator", () => {
    const view = profileFinanceHandler.project(change({ studentLoanPlans: [], birthYear: 1990 }), {
      ...prior,
      studentLoanPlans: ["PLAN_2", "POSTGRAD"],
    });
    expect(view.fields).toEqual([
      { name: "birthYear", before: "1988", after: "1990", format: "text" },
      { name: "studentLoanPlans", before: "PLAN_2,POSTGRAD", after: "NONE", format: "text" },
    ]);
  });
});

describe("profile_finance target", () => {
  it("is keyed on the caller, never an id from the agent", async () => {
    expect(await profileFinanceHandler.loadForStage(em, "user-1", "user-2")).toBeNull();
  });
});
