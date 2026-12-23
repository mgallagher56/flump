// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  applyHousingStatusChange,
  buildOnboardingSeedJobs,
  deriveOnboardingSummary,
  draftFromValues,
  HOUSING_STATUSES,
  inferModules,
  INITIAL_VALUES,
  onboardingProfileUpdate,
  onboardingTakeHomeFacts,
  ownsHome,
  stepHasEntries,
  stepperStates,
  valuesFromProfile,
} from "./onboarding.js";
import type { OnboardingSeedInput, OnboardingValues } from "./onboarding.js";

const v = (patch: Partial<OnboardingValues> = {}): OnboardingValues => ({
  ...INITIAL_VALUES,
  ...patch,
});
const NOW = new Date("2026-06-01T12:00:00Z");

const NOTHING: OnboardingSeedInput = {
  cash: 0,
  pensionPot: 0,
  mortgageBalance: 0,
  unsecuredDebt: 0,
  monthlyTakeHome: 0,
  housingStatus: null,
  monthlyHousing: 0,
  otherOutgoings: 0,
};
const seed = (patch: Partial<OnboardingSeedInput>) =>
  buildOnboardingSeedJobs({ ...NOTHING, ...patch }).filter((job) => job.enabled);

describe("what Finish creates", () => {
  it("creates nothing when nothing was entered", () => {
    expect(seed({})).toEqual([]);
  });

  it("creates each account with its type and balance", () => {
    expect(seed({ cash: 8000, pensionPot: 22_000, unsecuredDebt: 3000 })).toEqual([
      {
        key: "account:Cash and emergency savings",
        endpoint: "/accounts",
        payload: {
          name: "Cash and emergency savings",
          type: "Saving",
          balance: 8000,
          isCurrent: true,
        },
        enabled: true,
      },
      {
        key: "account:Workplace and personal pension",
        endpoint: "/accounts",
        payload: {
          name: "Workplace and personal pension",
          type: "Pension",
          balance: 22_000,
          isCurrent: true,
        },
        enabled: true,
      },
      {
        key: "account:Cards and loans",
        endpoint: "/accounts",
        payload: { name: "Cards and loans", type: "Credit Card", balance: 3000, isCurrent: true },
        enabled: true,
      },
    ]);
  });

  it("creates a mortgage and its home in one call", () => {
    const home = { housingStatus: "mortgage", propertyValue: 320_000 } as const;
    expect(seed({ ...home, mortgageBalance: 210_000 })).toEqual([
      {
        key: "account:Residential Mortgage",
        endpoint: "/accounts/mortgage-with-property",
        payload: {
          mortgage: {
            name: "Residential Mortgage",
            accountSubtype: "residential_mortgage",
            balance: 210_000,
            isCurrent: true,
          },
          property: { name: "Home (your estimate)", balance: 320_000 },
        },
        enabled: true,
      },
    ]);
  });

  it("creates the home alone, or the mortgage alone, when only one was given", () => {
    expect(seed({ housingStatus: "mortgage", propertyValue: 320_000 })).toEqual([
      {
        key: "account:Home (your estimate)",
        endpoint: "/accounts",
        payload: {
          name: "Home (your estimate)",
          type: "Property",
          accountSubtype: "home",
          balance: 320_000,
          isCurrent: true,
        },
        enabled: true,
      },
    ]);
    expect(seed({ housingStatus: "mortgage", mortgageBalance: 210_000 })).toEqual([
      {
        key: "account:Residential Mortgage",
        endpoint: "/accounts",
        payload: {
          name: "Residential Mortgage",
          type: "Mortgage",
          balance: 210_000,
          isCurrent: true,
        },
        enabled: true,
      },
    ]);
  });

  it.each(["renting", "living_with_family", null] as const)(
    "never saves a leftover home value for %s",
    (housingStatus) => {
      expect(seed({ housingStatus, propertyValue: 320_000 })).toEqual([]);
    },
  );

  it("creates the income and spending entries, monthly", () => {
    expect(seed({ monthlyTakeHome: 2500, otherOutgoings: 400 })).toEqual([
      {
        key: "entry:Monthly Take-Home Income",
        endpoint: "/budget-entries",
        payload: {
          name: "Monthly Take-Home Income",
          category: "income",
          amount: 2500,
          isIncome: true,
          frequency: "monthly",
        },
        enabled: true,
      },
      {
        key: "entry:General living and outgoings",
        endpoint: "/budget-entries",
        payload: {
          name: "General living and outgoings",
          category: "living",
          amount: 400,
          isIncome: false,
          frequency: "monthly",
        },
        enabled: true,
      },
    ]);
  });

  it.each([
    ["renting", "Rent Payment"],
    ["mortgage", "Mortgage Payment"],
    ["living_with_family", "Household contribution"],
  ] as const)(
    "links the housing line for %s to the saved payment, with no amount of its own",
    (housingStatus, name) => {
      expect(seed({ housingStatus, monthlyHousing: 900 })).toEqual([
        {
          key: `entry:${name}`,
          endpoint: "/budget-entries",
          payload: {
            name,
            category: "housing",
            amount: 0,
            isIncome: false,
            isEssential: true,
            frequency: "monthly",
            linkKind: "housing",
          },
          enabled: true,
        },
      ]);
      expect(seed({ housingStatus, monthlyHousing: 0 })).toEqual([]);
    },
  );

  it("adds no housing line for a home owned outright or an unanswered question", () => {
    expect(seed({ housingStatus: "own_outright", monthlyHousing: 900 })).toEqual([]);
    expect(seed({ housingStatus: null, monthlyHousing: 900 })).toEqual([]);
  });
});

describe("what Finish saves on the profile", () => {
  const SUMMARY = { monthlyHousing: 900, otherOutgoings: 400 };
  const finish = (patch: Partial<OnboardingValues>, firstRun = true) =>
    onboardingProfileUpdate(v(patch), SUMMARY, { firstRun, now: NOW });

  it("saves every answer given, in salary mode", () => {
    expect(
      finish({
        age: 30,
        employmentType: "self-employed",
        grossSalary: 40_000,
        monthlyTakeHome: 2500,
        taxRegion: "WALES",
        studentLoanPlan: "PLAN_2",
        housingStatus: "mortgage",
        monthlyOtherOutgoings: 400,
        pensionPercent: 0,
        isSalarySacrifice: true,
      }),
    ).toEqual({
      birthYear: 1996, // 2026 - 30
      annualSalary: 40_000,
      monthlyTakeHome: null, // the engine works it out from the salary
      employmentType: "self-employed",
      taxRegion: "WALES",
      studentLoanPlans: ["PLAN_2"],
      housingStatus: "mortgage",
      monthlyHousingCost: 900,
      monthlyOtherOutgoings: 400,
      hasMortgage: true,
      pensionPercent: 0,
      isSalarySacrifice: true,
    });
  });

  it("sends nothing for a question left blank", () => {
    const update = finish({}, false);
    expect(update.annualSalary).toBeNull();
    for (const field of [
      "housingStatus",
      "monthlyHousingCost",
      "monthlyOtherOutgoings",
      "hasMortgage",
      "pensionPercent",
      "isSalarySacrifice",
    ]) {
      expect(update).not.toHaveProperty(field);
    }
  });

  it("reads a typed take-home of 0 as none", () => {
    expect(finish({ incomeMode: "net", monthlyTakeHome: 0 }).monthlyTakeHome).toBeNull();
    expect(finish({ incomeMode: "net", monthlyTakeHome: 1 }).monthlyTakeHome).toBe(1);
  });

  it("counts a balance as a mortgage before housing is answered, and none on a home owned outright", () => {
    expect(finish({ mortgageBalance: 1 }).hasMortgage).toBe(true);
    expect(finish({ housingStatus: "own_outright", mortgageBalance: 0 }).hasMortgage).toBe(false);
  });
});

describe("Save and exit, and coming back", () => {
  it("keeps only what was answered", () => {
    expect(draftFromValues(v(), { now: NOW })).toEqual({});
    expect(draftFromValues(v({ grossSalary: 0 }), { now: NOW })).toEqual({});
    expect(draftFromValues(v({ incomeMode: "net", monthlyTakeHome: 0 }), { now: NOW })).toEqual({});
    expect(draftFromValues(v(), { employmentAnswered: true, now: NOW })).toEqual({
      employmentType: "employed",
    });
  });

  it("keeps the income of the mode it was typed in", () => {
    const both = { grossSalary: 40_000, monthlyTakeHome: 2500 };
    expect(draftFromValues(v({ ...both, incomeMode: "gross" }), { now: NOW })).toEqual({
      annualSalary: 40_000,
    });
    expect(draftFromValues(v({ ...both, incomeMode: "net" }), { now: NOW })).toEqual({
      monthlyTakeHome: 2500,
    });
  });

  it("keeps a housing payment of 0, and none for a home owned outright", () => {
    const housing = { monthlyHousingCost: 0, monthlyOtherOutgoings: 0 };
    expect(draftFromValues(v({ ...housing, housingStatus: "renting" }), { now: NOW })).toEqual({
      housingStatus: "renting",
      monthlyHousingCost: 0,
      monthlyOtherOutgoings: 0,
    });
    expect(draftFromValues(v({ ...housing, housingStatus: "own_outright" }), { now: NOW })).toEqual(
      { housingStatus: "own_outright", monthlyOtherOutgoings: 0 },
    );
  });

  it.each(["PLAN_1", "PLAN_2", "PLAN_4", "PLAN_5", "POSTGRAD"])("keeps loan plan %s", (plan) => {
    const draft = draftFromValues(v({ studentLoanPlan: plan }), { now: NOW });
    expect(draft).toEqual({ studentLoanPlans: [plan] });
    expect(valuesFromProfile(draft, NOW).studentLoanPlan).toBe(plan);
  });

  it("opens on every answer saved", () => {
    const answers = v({
      age: 41,
      employmentType: "self-employed",
      grossSalary: 52_000,
      taxRegion: "SCOTLAND",
      studentLoanPlan: "PLAN_4",
      housingStatus: "living_with_family",
      monthlyHousingCost: 150,
      monthlyOtherOutgoings: 0,
    });
    const draft = draftFromValues(answers, { employmentAnswered: true, now: NOW });
    expect(valuesFromProfile(draft, NOW)).toEqual(answers);
  });

  it("starts empty with no profile, a finished one, or answers it cannot use", () => {
    expect(valuesFromProfile(null, NOW)).toEqual(INITIAL_VALUES);
    expect(valuesFromProfile({ onboardingCompleted: true, annualSalary: 9 }, NOW)).toEqual(
      INITIAL_VALUES,
    );
    const unusable = {
      employmentType: "other",
      housingStatus: "somewhere",
      studentLoanPlans: [],
      annualSalary: 0,
      monthlyTakeHome: 0,
      birthYear: null,
      monthlyHousingCost: null,
      monthlyOtherOutgoings: null,
    };
    expect(valuesFromProfile(unusable, NOW)).toEqual(INITIAL_VALUES);
  });
});

const missing = (patch: Partial<OnboardingValues>) =>
  deriveOnboardingSummary(v(patch), { taxYear: "2026/27" }).missingForFinish;

const note = (patch: Partial<OnboardingValues>) =>
  deriveOnboardingSummary(v({ grossSalary: 40_000, taxRegion: "ENGLAND", ...patch }), {
    taxYear: "2025/26",
  }).takeHomeNote;

describe("the live figures", () => {
  it.each([
    // Take-home 2,000 less the 900 housing payment = 1,100. A home of 300,000 less a mortgage of
    // 180,000 = 120,000. Owned outright, the form clears the mortgage, so all 300,000 counts.
    ["renting", 180_000, 900, 1100, 0],
    ["mortgage", 180_000, 900, 1100, 120_000],
    ["living_with_family", 180_000, 900, 1100, 0],
    ["own_outright", null, 0, 2000, 300_000],
    [null, 180_000, 0, 2000, 0],
  ] as const)(
    "housing %s, mortgage %s: payment %s, left over %s, equity %s",
    (housingStatus, mortgageBalance, payment, leftOver, equity) => {
      const s = deriveOnboardingSummary(
        v({
          incomeMode: "net",
          monthlyTakeHome: 2000,
          housingStatus,
          monthlyHousingCost: 900,
          propertyValue: 300_000,
          mortgageBalance,
        }),
        { taxYear: "2026/27" },
      );
      expect(s.monthlyHousing).toBe(payment);
      expect(s.monthlySurplus).toBe(leftOver);
      expect(s.homeEquity).toBe(equity);
      expect(s.startingNetWorth).toBe(equity);
      expect(ownsHome(housingStatus)).toBe(equity > 0);
    },
  );

  it("is all zero with nothing entered, and says there is no net worth to show", () => {
    expect(deriveOnboardingSummary(v(), { taxYear: "2026/27" })).toMatchObject({
      hasIncome: false,
      missingIncome: true,
      canFinish: false,
      monthlyTakeHome: 0,
      annualTakeHome: 0,
      takeHomeRefusal: null,
      takeHomeTyped: false,
      monthlyHousing: 0,
      otherOutgoings: 0,
      monthlySurplus: 0,
      homeEquity: 0,
      startingNetWorth: 0,
      hasNetWorthInputs: false,
    });
  });

  it.each(["cashSavings", "pensionPot", "propertyValue", "unsecuredDebt"] as const)(
    "has a net worth to show once %s is given, 0 included",
    (field) => {
      expect(
        deriveOnboardingSummary(v({ [field]: 0 }), { taxYear: "2026/27" }).hasNetWorthInputs,
      ).toBe(true);
    },
  );

  it("says which of income and region stops Finish", () => {
    const region = { taxRegion: "ENGLAND" } as const;
    expect(missing({})).toMatch(/income.*where you pay tax/);
    expect(missing(region)).toMatch(/income/);
    expect(missing(region)).not.toMatch(/tax/);
    expect(missing({ grossSalary: 1 })).toMatch(/where you pay tax/);
    expect(missing({ grossSalary: 1 })).not.toMatch(/income/);
    expect(missing({ ...region, grossSalary: 1 })).toBeNull();
    // A salary does not count while the take-home is what is asked for, nor the other way round.
    expect(missing({ ...region, incomeMode: "net", grossSalary: 1 })).toMatch(/income/);
    expect(missing({ ...region, monthlyTakeHome: 1 })).toMatch(/income/);
  });

  it("names the deductions in the take-home, and only those", () => {
    const loan = { studentLoanPlan: "PLAN_2" };
    expect(note({ pensionPercent: 0 })).toBeNull();
    expect(note({ pensionPercent: 5.5 })).toMatch(/your 5\.5% pension$/);
    expect(note({ pensionPercent: 0, ...loan })).toMatch(/your student loan$/);
    expect(note({ pensionPercent: 5, ...loan })).toMatch(/your 5% pension and student loan$/);
    // Blank is not 0%: the figure has no pension in it, and the note says so.
    expect(note({ pensionPercent: null })).toMatch(/^Before any pension/);
    expect(note({ pensionPercent: null, ...loan })).toMatch(/student loan.*Before any pension/);
  });

  it("hands the engine the answers as given, with none for a blank", () => {
    expect(onboardingTakeHomeFacts(v())).toEqual({
      annualSalary: null,
      employmentType: "employed",
      taxRegion: null,
      studentLoanPlans: [],
      pensionPercent: 0,
      isSalarySacrifice: false,
    });
    expect(
      onboardingTakeHomeFacts(
        v({
          grossSalary: 1,
          studentLoanPlan: "PLAN_5",
          pensionPercent: 4,
          isSalarySacrifice: true,
        }),
      ),
    ).toMatchObject({
      annualSalary: 1,
      studentLoanPlans: ["PLAN_5"],
      pensionPercent: 4,
      isSalarySacrifice: true,
    });
  });
});

describe("the form", () => {
  const FILLED = {
    monthlyHousingCost: 1200,
    propertyValue: 300_000,
    mortgageBalance: 180_000,
  };

  it.each([
    ["mortgage", 300_000, 180_000],
    ["own_outright", 300_000, null],
    ["renting", null, null],
    ["living_with_family", null, null],
  ] as const)("changing to %s keeps the home value %s and the balance %s", (to, value, balance) => {
    const from = to === "mortgage" ? "own_outright" : "mortgage";
    expect(applyHousingStatusChange(v({ ...FILLED, housingStatus: from }), to)).toEqual(
      v({
        housingStatus: to,
        monthlyHousingCost: null,
        propertyValue: value,
        mortgageBalance: balance,
      }),
    );
  });

  it("choosing the same answer again keeps the payment", () => {
    for (const status of HOUSING_STATUSES) {
      const again = applyHousingStatusChange(v({ ...FILLED, housingStatus: status }), status);
      expect(again.monthlyHousingCost).toBe(1200);
    }
  });

  it.each([
    ["income", { grossSalary: 0 }],
    ["income", { monthlyTakeHome: 0 }],
    ["income", { taxRegion: "WALES" }],
    ["income", { age: 30 }],
    ["housing", { housingStatus: "renting" }],
    ["housing", { monthlyHousingCost: 0 }],
    ["housing", { propertyValue: 0 }],
    ["housing", { mortgageBalance: 0 }],
    ["savings", { cashSavings: 0 }],
    ["savings", { pensionPot: 0 }],
    ["savings", { pensionPercent: 0 }],
    ["savings", { isSalarySacrifice: false }],
    ["savings", { unsecuredDebt: 0 }],
  ] as const)("the %s step counts as answered with %o, and no other step does", (step, patch) => {
    const answered = (["income", "housing", "savings", "review"] as const).filter((id) =>
      stepHasEntries(id, v(patch)),
    );
    expect(answered).toEqual([step]);
    expect(stepHasEntries(undefined, v(patch))).toBe(false);
  });

  it("marks steps by what was done, leaving out the current one and those still to come", () => {
    // On step 2 of 4: income was skipped by hand, housing is current, savings was done earlier.
    expect(
      stepperStates({ income: "skipped", housing: "complete", savings: "complete" }, 2),
    ).toEqual({ income: "skipped", savings: "complete" });
    expect(stepperStates({}, 1)).toEqual({});
  });
});

describe("inferModules, one answer at a time", () => {
  const BASE = ["accounts", "budget", "savings"];
  it.each([
    [{ unsecuredDebt: 1 }, ["debt"]],
    [{ unsecuredDebt: 0 }, []],
    [{ pensionPot: 1 }, ["pension"]],
    [{ pensionPercent: 1 }, ["pension"]],
    [{ pensionPot: 0, pensionPercent: 0 }, []],
    [{ housingStatus: "mortgage" }, ["mortgage"]],
    [{ mortgageBalance: 1 }, ["mortgage"]],
    [{ propertyValue: 1 }, ["mortgage"]],
    [{ housingStatus: "renting", mortgageBalance: 0, propertyValue: 0 }, []],
  ] as const)("%o adds %o", (patch, added) => {
    expect(inferModules(v(patch))).toEqual([...BASE, ...added]);
  });
});
