import { PROFILE_FINANCE_FIELDS, UpdateProfileRequest } from "@flump/api-contract";
import type { EntityManager, FindOneOptions } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import type { JsonObject, StagedChange } from "../../entities/import-batch.entity";
import type { UserProfile } from "../../entities/user-profile.entity";
import { accountHandler } from "../finance/account-change.handler";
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
  secondIncomeMonthly: null,
  hasRentalIncome: false,
  rentalIncomeMonthly: null,
  pensionPercent: 5,
  pensionEmployerPercent: 3,
  isSalarySacrifice: false,
  isSalarySacrificeEmployerNi: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: ["PLAN_2"],
  housingStatus: "renting",
  monthlyHousingCost: 950,
  hasMortgage: false,
  propertyOwnershipShare: 100,
  monthlyOtherOutgoings: 1100,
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
    ["avatarUrl", "data:image/png;base64,AAAA"],
    ["enabledPages", ["budget"]],
    ["dashboardWidgets", ["debt"]],
    ["phoneTabs", ["budget", "debt", "tax"]],
    ["quickActions", []],
    ["yourYearHidden", ["years"]],
    ["yearStartMonth", 4],
    ["goalOrder", []],
    ["homeDefaultCharts", ["pie"]],
    ["homeCharts", []],
    ["homeLayout", []],
    ["clearView", true],
    ["appColour", "sky"],
    ["checkInDay", 3],
    ["childBenefitChildren", 2],
    ["breathingRoomTargetMonths", 6],
    ["taxPotAccountId", "6f1c2b52-3f0a-4d0e-9a53-0f2f6f0c7a11"],
    ["taxPotPaymentsOnAccount", true],
    ["onboardingCompleted", true],
    ["partnerMode", true],
    ["customBudgetCategories", ["Pets"]],
    ["netWorthCountsProperty", false],
    ["currency", "EUR"],
    ["country", "FR"],
    ["netWorthCountsStudentLoan", false],
    ["dashboardWidgetOrder", ["debt"]],
    // Unused: the mortgage account holds the repayment type the mortgage page reads and writes.
    ["mortgageType", "interest-only"],
  ])("refuses %s on its own key, never as an unknown key", (key, value) => {
    const issue = schema?.safeParse({ [key]: value }).error?.issues[0];
    expect(issue?.path).toEqual([key]);
    expect(issue?.code).not.toBe("unrecognized_keys");
  });

  it("refuses every profile field outside the allow-list, including any added later", () => {
    const refused = Object.keys(UpdateProfileRequest.shape).filter(
      (key) =>
        key !== "payPaidFrom" && !(PROFILE_FINANCE_FIELDS as ReadonlyArray<string>).includes(key),
    );
    // By name, not by count: a new profile field lands here until someone decides that an AI
    // connection may change it, and two branches that each add one do not both edit one number.
    expect(refused.sort()).toEqual([
      "appColour",
      "avatarUrl",
      "breathingRoomExcludedAccountIds",
      "breathingRoomKeptIncomeIds",
      "breathingRoomTargetMonths",
      "checkInDay",
      "childBenefitChildren",
      "clearView",
      "country",
      "currency",
      "customBudgetCategories",
      "dashboardWidgetOrder",
      "dashboardWidgets",
      "enabledPages",
      "firstName",
      "goalOrder",
      "homeCharts",
      "homeDefaultCharts",
      "homeLayout",
      "introsSeen",
      "lastName",
      "mortgageType",
      "netWorthCountsPension",
      "netWorthCountsProperty",
      "netWorthCountsStudentLoan",
      "onboardingCompleted",
      "partnerMode",
      "payCorrection",
      "phoneTabs",
      "quickActions",
      "taxPotAccountId",
      "taxPotPaymentsOnAccount",
      "yearStartMonth",
      "yourYearHidden",
    ]);
    for (const key of refused) {
      expect(schema?.safeParse({ [key]: null }).error?.issues[0]?.path).toEqual([key]);
    }
  });

  it("allows the income, housing and mortgage inputs, each by the form's rules", () => {
    expect(
      schema?.safeParse({
        secondIncomeMonthly: 300,
        hasRentalIncome: true,
        rentalIncomeMonthly: 650,
        housingStatus: "living_with_family",
        monthlyHousingCost: 200,
        hasMortgage: false,
        propertyOwnershipShare: 50,
        monthlyOtherOutgoings: 900,
      }).success,
    ).toBe(true);
    for (const [key, value] of [
      ["housingStatus", "houseboat"],
      ["propertyOwnershipShare", 0],
      ["propertyOwnershipShare", 100.5],
      ["monthlyOtherOutgoings", -5],
      ["secondIncomeMonthly", 10.001],
      ["hasRentalIncome", "yes"],
    ] as const) {
      expect(schema?.safeParse({ [key]: value }).error?.issues[0]?.path, key).toEqual([key]);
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

describe("profile_finance outside the UK", () => {
  const abroad = { ...prior, keepsTakeHome: true };

  it("refuses an edit of each answer only the UK rules read, on that field", async () => {
    for (const fields of [
      { annualSalary: 45_000 },
      { payBasis: "salary" as const },
      { hourlyRate: 20 },
      { payDayAmount: 500 },
      { usualHoursAWeek: 30 },
      { payFrequency: "weekly" as const },
      { paidTwiceAMonth: true },
      { pensionPercent: 5 },
      { pensionEmployerPercent: 3 },
      { isSalarySacrifice: true },
      { isSalarySacrificeEmployerNi: true },
      { taxRegion: "SCOTLAND" as const },
      { studentLoanPlans: [] },
    ]) {
      expect(await edit(fields, abroad)).toEqual({ field: Object.keys(fields)[0] });
    }
  });

  it("takes an edit of the answers that are not the UK's", async () => {
    expect(await edit({ monthlyTakeHome: 3000, secondIncomeMonthly: 100 }, abroad)).toBeNull();
  });
});

describe("profile_finance hourly pay", () => {
  const hourly = {
    ...prior,
    payBasis: "hourly",
    hourlyRate: 12.5,
    usualHoursAWeek: 30,
    annualSalary: 19_500,
  };

  it("refuses hourly pay at staging without a rate or usual hours, on the missing field", async () => {
    expect(await edit({ payBasis: "hourly", usualHoursAWeek: 30 })).toEqual({
      field: "hourlyRate",
    });
    expect(await edit({ payBasis: "hourly", hourlyRate: 12.5 })).toEqual({
      field: "usualHoursAWeek",
    });
    expect(await edit({ payBasis: "hourly", hourlyRate: 12.5, usualHoursAWeek: 30 })).toBeNull();
  });

  it("refuses a salary sent with hourly pay unless the rate and hours set it", async () => {
    const body = { payBasis: "hourly", hourlyRate: 12.5, usualHoursAWeek: 30 };
    expect(await edit({ ...body, annualSalary: 25_000 })).toEqual({ field: "annualSalary" });
    // £12.50 x 30 x 52 = £19,500.
    expect(await edit({ ...body, annualSalary: 19_500 })).toBeNull();
    // A different salary without a basis turns hourly pay back into a salary: allowed.
    expect(await edit({ annualSalary: 25_000 }, hourly)).toBeNull();
  });

  it("reads the hours log's average at staging, so the salary checked is the one saved", async () => {
    // A stored row the way Postgres gives it (decimals as strings), read through the handler's
    // own select: the logged average must be among the columns it reads.
    let selected: FindOneOptions<UserProfile>["select"] = {};
    const stored = new Map<string, unknown>(
      Object.entries({
        ...hourly,
        annualSalary: "20800.00",
        hourlyRate: "12.50",
        usualHoursAWeek: "30.00",
        loggedHoursAWeek: "32.00",
        updatedAt: new Date("2026-12-18T09:00:00Z"),
      }),
    );
    // Like `em` above: an object with only the one method the read uses.
    const reader: EntityManager = Object.assign(Object.create(null), {
      getRepository: () => ({
        findOne: async (options: FindOneOptions<UserProfile>) => {
          selected = options.select;
          return Object.fromEntries(
            Object.keys(options.select ?? {}).map((key) => [key, stored.get(key)]),
          );
        },
      }),
    });
    const loaded = await profileFinanceHandler.loadForStage(reader, "user-1", "user-1");
    expect(selected).toMatchObject({ loggedHoursAWeek: true });
    expect(loaded?.prior.loggedHoursAWeek).toBe(32);
    // £12.50 x 32 logged hours x 52 = £20,800: the logged figure passes, the usual-hours one not.
    const body = { payBasis: "hourly", hourlyRate: 12.5, usualHoursAWeek: 30 };
    const before = loaded?.prior ?? prior;
    expect(await edit({ ...body, annualSalary: 20_800 }, before)).toBeNull();
    expect(await edit({ ...body, annualSalary: 19_500 }, before)).toEqual({
      field: "annualSalary",
    });
  });

  it("shows the salary new hours set, and the take-home it clears", () => {
    const view = profileFinanceHandler.project(change({ usualHoursAWeek: 20 }), {
      ...hourly,
      monthlyTakeHome: 1400,
    });
    // £12.50 x 20 x 52 = £13,000.
    expect(view.fields).toEqual([
      { name: "annualSalary", before: 19_500, after: 13_000, format: "money" },
      { name: "usualHoursAWeek", before: 30, after: 20, format: "number" },
      { name: "monthlyTakeHome", before: 1400, after: null, format: "money" },
    ]);
  });

  it("shows hourly pay going back to a salary when a different salary is sent", () => {
    const view = profileFinanceHandler.project(change({ annualSalary: 25_000 }), {
      ...hourly,
      monthlyTakeHome: null,
    });
    expect(view.fields).toEqual([
      { name: "annualSalary", before: 19_500, after: 25_000, format: "money" },
      { name: "payBasis", before: "hourly", after: "salary", format: "text" },
    ]);
  });
});

describe("profile_finance pay typed per pay day", () => {
  const weekly = { ...prior, payFrequency: "weekly", payDayAmount: 520, annualSalary: 27_040 };

  it("refuses an amount with hourly pay, on the amount", async () => {
    const hourly = { payBasis: "hourly", hourlyRate: 12.5, usualHoursAWeek: 30 };
    expect(await edit({ ...hourly, payDayAmount: 500 })).toEqual({ field: "payDayAmount" });
  });

  it("refuses a salary sent with an amount unless the amount sets it", async () => {
    const body = { payFrequency: "weekly", payDayAmount: 600 };
    expect(await edit({ ...body, annualSalary: 30_000 })).toEqual({ field: "annualSalary" });
    // £600 x 52 = £31,200.
    expect(await edit({ ...body, annualSalary: 31_200 })).toBeNull();
    expect(await edit(body)).toBeNull();
    // A salary on its own is a typed salary again.
    expect(await edit({ annualSalary: 30_000 }, weekly)).toBeNull();
  });

  it("shows the salary a new amount sets, and the take-home it clears", () => {
    const view = profileFinanceHandler.project(change({ payDayAmount: 600 }), weekly);
    expect(view.fields).toEqual([
      { name: "annualSalary", before: 27_040, after: 31_200, format: "money" },
      { name: "payDayAmount", before: 520, after: 600, format: "money" },
      { name: "monthlyTakeHome", before: 2700, after: null, format: "money" },
    ]);
  });

  it("shows the amount a different salary or frequency clears", () => {
    const salary = profileFinanceHandler.project(change({ annualSalary: 30_000 }), weekly);
    expect(salary.fields).toContainEqual({
      name: "payDayAmount",
      before: 520,
      after: null,
      format: "money",
    });
    const frequency = profileFinanceHandler.project(change({ payFrequency: "monthly" }), weekly);
    expect(frequency.fields).toEqual([
      { name: "payFrequency", before: "weekly", after: "monthly", format: "text" },
      { name: "payDayAmount", before: 520, after: null, format: "money" },
    ]);
  });

  it("puts the amount back with the salary and frequency on an undo", () => {
    const applied = {
      before: { ...weekly, payBasis: "salary" },
      after: { ...weekly, payBasis: "salary", payFrequency: "monthly", payDayAmount: null },
    };
    expect(
      profileFinanceHandler.editSnapshot(weekly, { payFrequency: "monthly" }, applied),
    ).toEqual({
      annualSalary: 27_040,
      payFrequency: "weekly",
      payBasis: "salary",
      payDayAmount: 520,
      monthlyTakeHome: 2700,
    });
  });
});

describe("profile_finance pay twice a month", () => {
  it("is read from the one column it is stored in", async () => {
    let selected: FindOneOptions<UserProfile>["select"] = {};
    const reader: EntityManager = Object.assign(Object.create(null), {
      getRepository: () => ({
        findOne: async (options: FindOneOptions<UserProfile>) => {
          selected = options.select;
          return { payFrequency: "twice-monthly", updatedAt: new Date("2026-12-22T09:00:00Z") };
        },
      }),
    });
    const loaded = await profileFinanceHandler.loadForStage(reader, "user-1", "user-1");
    expect(selected).toMatchObject({ payFrequency: true });
    expect(selected).not.toHaveProperty("paidTwiceAMonth");
    expect(loaded?.prior).toMatchObject({ payFrequency: "monthly", paidTwiceAMonth: true });
  });

  const weekly = {
    ...prior,
    payFrequency: "weekly",
    paidTwiceAMonth: false,
    payDayAmount: 520,
    annualSalary: 27_040,
  };
  const twice = {
    ...prior,
    payFrequency: "monthly",
    paidTwiceAMonth: true,
    payDayAmount: 1000,
    annualSalary: 24_000,
  };

  it("refuses it with a frequency that is not by the month, on the answer", async () => {
    expect(await edit({ payFrequency: "weekly", paidTwiceAMonth: true })).toEqual({
      field: "paidTwiceAMonth",
    });
    expect(await edit({ payFrequency: "monthly", paidTwiceAMonth: true })).toBeNull();
  });

  it("counts an amount over 24 pay days", async () => {
    // £1,200 x 24 = £28,800.
    expect(await edit({ payDayAmount: 1200, annualSalary: 28_800 }, twice)).toBeNull();
    expect(await edit({ payDayAmount: 1200, annualSalary: 14_400 }, twice)).toEqual({
      field: "annualSalary",
    });
  });

  it("shows both halves of the change, and the amount it clears", () => {
    const view = profileFinanceHandler.project(change({ paidTwiceAMonth: true }), weekly);
    expect(view.fields).toEqual([
      { name: "payFrequency", before: "weekly", after: "monthly", format: "text" },
      expect.objectContaining({ name: "paidTwiceAMonth" }),
      { name: "payDayAmount", before: 520, after: null, format: "money" },
    ]);
    const away = profileFinanceHandler.project(change({ payFrequency: "weekly" }), twice);
    expect(away.fields.map((field) => field.name)).toEqual([
      "payFrequency",
      "paidTwiceAMonth",
      "payDayAmount",
    ]);
  });

  it("an undo puts both halves back", () => {
    const applied = {
      before: twice,
      after: { ...twice, paidTwiceAMonth: false, payDayAmount: null },
    };
    expect(
      profileFinanceHandler.editSnapshot(twice, { paidTwiceAMonth: false }, applied),
    ).toMatchObject({ payFrequency: "monthly", paidTwiceAMonth: true, payDayAmount: 1000 });
  });
});

describe("profile_finance rules across fields, as the app's forms keep them", () => {
  it("needs the housing amount with a new answer to where the person lives", async () => {
    expect(await edit({ housingStatus: "mortgage", hasMortgage: true })).toEqual({
      field: "monthlyHousingCost",
    });
    expect(
      await edit({ housingStatus: "mortgage", hasMortgage: true, monthlyHousingCost: 1200 }),
    ).toBeNull();
    // The same answer again needs nothing more.
    expect(await edit({ housingStatus: "renting" })).toBeNull();
  });

  it("gives own with no mortgage no housing payment", async () => {
    expect(await edit({ housingStatus: "own_outright", monthlyHousingCost: 300 })).toEqual({
      field: "monthlyHousingCost",
    });
    expect(await edit({ housingStatus: "own_outright", monthlyHousingCost: null })).toBeNull();
    expect(await edit({ housingStatus: "own_outright", monthlyHousingCost: 0 })).toBeNull();
    expect(
      await edit({ monthlyHousingCost: 300 }, { ...prior, housingStatus: "own_outright" }),
    ).toEqual({ field: "monthlyHousingCost" });
  });

  it("needs an answer to where the person lives for a housing amount", async () => {
    const unanswered = { ...prior, housingStatus: null, monthlyHousingCost: null };
    expect(await edit({ monthlyHousingCost: 800 }, unanswered)).toEqual({
      field: "housingStatus",
    });
    expect(
      await edit({ housingStatus: "renting", monthlyHousingCost: 800 }, unanswered),
    ).toBeNull();
    // Clearing the answer clears the amount with it.
    expect(await edit({ housingStatus: null })).toEqual({ field: "monthlyHousingCost" });
    expect(await edit({ housingStatus: null, monthlyHousingCost: null })).toBeNull();
  });

  it("keeps paying a mortgage and having one together", async () => {
    expect(await edit({ housingStatus: "mortgage", monthlyHousingCost: 1200 })).toEqual({
      field: "hasMortgage",
    });
    const paying = { ...prior, housingStatus: "mortgage", hasMortgage: true };
    expect(await edit({ hasMortgage: false }, paying)).toEqual({ field: "hasMortgage" });
    expect(await edit({ hasMortgage: true }, paying)).toBeNull();
    // A renter may still have a mortgage (a buy-to-let).
    expect(await edit({ hasMortgage: true })).toBeNull();
  });

  it("keeps a rental income figure for someone with rental income", async () => {
    expect(await edit({ rentalIncomeMonthly: 650 })).toEqual({ field: "rentalIncomeMonthly" });
    expect(await edit({ hasRentalIncome: true, rentalIncomeMonthly: 650 })).toBeNull();
    const letting = { ...prior, hasRentalIncome: true, rentalIncomeMonthly: 650 };
    expect(await edit({ hasRentalIncome: false }, letting)).toEqual({ field: "hasRentalIncome" });
    expect(await edit({ hasRentalIncome: false, rentalIncomeMonthly: null }, letting)).toBeNull();
  });

  it("leaves values saved before a rule alone when the edit does not touch them", async () => {
    const legacy = {
      ...prior,
      housingStatus: "own_outright",
      monthlyHousingCost: 400,
      hasRentalIncome: false,
      rentalIncomeMonthly: 500,
    };
    expect(
      await edit({ secondIncomeMonthly: 200, monthlyOtherOutgoings: 1000 }, legacy),
    ).toBeNull();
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

  it("puts back the basis, rate and hours with any change to the salary, so undo keeps them in step", () => {
    const hourly = {
      ...prior,
      annualSalary: 19_500,
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      monthlyTakeHome: null,
    };
    // £12.50 x 20 hours x 52 = £13,000: the hours edit moved the salary too.
    const applied = {
      before: hourly,
      after: { ...hourly, usualHoursAWeek: 20, annualSalary: 13_000 },
    };
    // The take-home figure goes back too, as it was (none here): undo sends the salary back, and a
    // salary saved without a take-home figure clears a typed one.
    expect(profileFinanceHandler.editSnapshot(hourly, { usualHoursAWeek: 20 }, applied)).toEqual({
      annualSalary: 19_500,
      payBasis: "hourly",
      hourlyRate: 12.5,
      usualHoursAWeek: 30,
      monthlyTakeHome: null,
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

  it("shows the housing, mortgage and income inputs by kind: amounts, choices, yes or no", () => {
    const view = profileFinanceHandler.project(
      change({
        housingStatus: "mortgage",
        monthlyHousingCost: 1200,
        hasMortgage: true,
        propertyOwnershipShare: 50,
        hasRentalIncome: true,
        rentalIncomeMonthly: 650,
        secondIncomeMonthly: 300,
        monthlyOtherOutgoings: 900,
      }),
      prior,
    );
    expect(view.fields).toEqual([
      { name: "secondIncomeMonthly", before: null, after: 300, format: "money" },
      { name: "hasRentalIncome", before: false, after: true, format: "text" },
      { name: "rentalIncomeMonthly", before: null, after: 650, format: "money" },
      { name: "housingStatus", before: "renting", after: "mortgage", format: "text" },
      { name: "monthlyHousingCost", before: 950, after: 1200, format: "money" },
      { name: "hasMortgage", before: false, after: true, format: "text" },
      { name: "propertyOwnershipShare", before: 100, after: 50, format: "number" },
      { name: "monthlyOtherOutgoings", before: 1100, after: 900, format: "money" },
    ]);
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

describe("profile_finance commit order", () => {
  it("is applied after account changes, so a Student Loan account edit's plan comes first", () => {
    // The integration suite (imports-changes-profile) shows the outcome; this pins the order.
    expect(profileFinanceHandler.commitOrder ?? 0).toBeGreaterThan(accountHandler.commitOrder ?? 0);
  });
});

describe("profile_finance target", () => {
  it("is keyed on the caller, never an id from the agent", async () => {
    expect(await profileFinanceHandler.loadForStage(em, "user-1", "user-2")).toBeNull();
  });
});

describe("profile_finance outside the UK, where a salary clears nothing", () => {
  const abroad: JsonObject = { ...prior, keepsTakeHome: true };

  it("shows no take-home change with a new salary", () => {
    const view = profileFinanceHandler.project(change({ annualSalary: 48_000 }), abroad);
    expect(view.fields.map((f) => f.name)).toEqual(["annualSalary"]);
  });
});
