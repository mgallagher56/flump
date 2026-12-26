import { describe, expect, it } from "vite-plus/test";
import {
  AgentUpdateRetirementPlanRequest,
  MAX_RETIREMENT_FINAL_SALARY_PENSIONS,
  MAX_RETIREMENT_SPENDING_STEPS,
  RetirementPlanDto,
  UpsertRetirementPlanRequest,
} from "./domains/retirement.js";
import {
  AgentUpdateProfileFinanceRequest,
  PROFILE_FINANCE_FIELDS,
} from "./domains/update-profile.js";

const ok = (body: unknown) => UpsertRetirementPlanRequest.safeParse(body).success;

describe("UpsertRetirementPlanRequest ages", () => {
  it("needs the plan-to age to be after the retirement age", () => {
    // The rule: planToAge must be greater than retirementAge, so 68 after 67 passes, and the same
    // age or an earlier one is refused.
    expect(ok({ retirementAge: 67, planToAge: 68 })).toBe(true);
    expect(ok({ retirementAge: 67, planToAge: 67 })).toBe(false);
    expect(ok({ retirementAge: 67, planToAge: 60 })).toBe(false);
  });

  it("names planToAge as the field at fault", () => {
    const result = UpsertRetirementPlanRequest.safeParse({ retirementAge: 67, planToAge: 60 });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([["planToAge"]]);
  });

  it("checks the order only when both ages are given", () => {
    // Either age left out or cleared to null leaves nothing to compare.
    expect(ok({ retirementAge: 67 })).toBe(true);
    expect(ok({ planToAge: 60 })).toBe(true);
    expect(ok({ retirementAge: null, planToAge: 60 })).toBe(true);
    expect(ok({ retirementAge: 67, planToAge: null })).toBe(true);
  });
});

const step = (fromAge: number, yearlyAmount = 20_000) => ({ fromAge, yearlyAmount });

describe("UpsertRetirementPlanRequest spending changes", () => {
  const ages = { retirementAge: 67, planToAge: 90 };

  it("takes up to three, each later than the one before and inside the plan", () => {
    expect(ok({ ...ages, spendingSteps: [step(68), step(75), step(89)] })).toBe(true);
    expect(ok({ ...ages, spendingSteps: [] })).toBe(true);
    expect(ok({ spendingSteps: [step(70), step(75), step(80), step(85)] })).toBe(false);
    expect(ok({ ...ages, spendingSteps: [step(75), step(75)] })).toBe(false);
    expect(ok({ ...ages, spendingSteps: [step(67)] })).toBe(false);
    expect(ok({ ...ages, spendingSteps: [step(90)] })).toBe(false);
    expect(ok({ spendingSteps: [step(75, 0)] })).toBe(false);
    expect(ok({ spendingSteps: [step(75.5)] })).toBe(false);
  });

  it("holds as many as the engine's form offers", () => {
    expect(MAX_RETIREMENT_SPENDING_STEPS).toBe(3);
  });

  it("holds an agent's edit to the same rules", () => {
    const agent = (fields: unknown) => AgentUpdateRetirementPlanRequest.safeParse(fields);
    expect(agent({ ...ages, spendingSteps: [step(75), step(85)] }).success).toBe(true);
    expect(agent({ spendingSteps: [] }).success).toBe(true);
    for (const spendingSteps of [[step(67)], [step(90)], [step(85), step(75)]]) {
      const result = agent({ ...ages, spendingSteps });
      expect(result.error?.issues[0]?.path).toEqual(["spendingSteps"]);
    }
  });

  it("reads a plan from a backend older than the changes as having none", () => {
    expect(RetirementPlanDto.shape.spendingSteps.parse(undefined)).toEqual([]);
  });
});

const takes = (...finalSalaryPensions: Array<unknown>) => ok({ finalSalaryPensions });

describe("final salary pensions", () => {
  const pension = { fromAge: 65, yearlyAmount: 10_000, risesWithPrices: true };
  const other = { ...pension, paidFromSalary: false };

  it("takes up to three, from ages 50 to 75, with salary paying into one at most", () => {
    const fromPay = { ...pension, paidFromSalary: true };
    expect(takes()).toBe(true);
    expect(takes(fromPay, other, { ...other, fromAge: 50 })).toBe(true);
    expect(takes(other, other, other, other)).toBe(false);
    expect(takes(fromPay, fromPay)).toBe(false);
    expect(takes({ ...other, fromAge: 49 })).toBe(false);
    expect(takes({ ...other, fromAge: 76 })).toBe(false);
    expect(takes({ ...other, yearlyAmount: 0 })).toBe(false);
    expect(takes(pension)).toBe(false);
    expect(takes({ ...other, name: "Scheme" })).toBe(false);
  });

  it("holds as many as the engine's form offers, for a person and an agent", () => {
    expect(MAX_RETIREMENT_FINAL_SALARY_PENSIONS).toBe(3);
    const agent = (...finalSalaryPensions: Array<unknown>) =>
      AgentUpdateRetirementPlanRequest.safeParse({ finalSalaryPensions });
    expect(agent(other, other, other).success).toBe(true);
    const result = agent(other, other, other, other);
    expect(result.error?.issues[0]?.path).toEqual(["finalSalaryPensions"]);
    expect(RetirementPlanDto.shape.finalSalaryPensions.parse(undefined)).toEqual([]);
  });
});

const UUID_A = "11111111-1111-4111-8111-111111111111";
const UUID_B = "22222222-2222-4222-8222-222222222222";
const plan = (fields: unknown) => AgentUpdateRetirementPlanRequest.safeParse(fields);
const profile = (fields: unknown) => AgentUpdateProfileFinanceRequest.safeParse(fields);

describe("agent change set schemas (retirement_plan, profile_finance)", () => {
  it("keeps the form's age rule on the retirement plan edit, on the edge", () => {
    expect(
      AgentUpdateRetirementPlanRequest.safeParse({ retirementAge: 67, planToAge: 68 }).success,
    ).toBe(true);
    expect(
      AgentUpdateRetirementPlanRequest.safeParse({ retirementAge: 67, planToAge: 67 }).success,
    ).toBe(false);
  });

  it("never lets an agent set a name, the email or the picture", () => {
    expect(PROFILE_FINANCE_FIELDS).not.toContain("firstName");
    expect(PROFILE_FINANCE_FIELDS).not.toContain("lastName");
    expect(PROFILE_FINANCE_FIELDS).not.toContain("avatarUrl");
    for (const key of ["firstName", "lastName", "avatarUrl"]) {
      expect(
        AgentUpdateProfileFinanceRequest.safeParse({ [key]: "x" }).error?.issues[0]?.path,
      ).toEqual([key]);
    }
    expect(AgentUpdateProfileFinanceRequest.safeParse({ email: "a@b.test" }).success).toBe(false);
  });

  it("takes a budget line target as the form sets it: continues or stops, each line once", () => {
    const lines = [
      { budgetEntryId: UUID_A, status: "stops" },
      { budgetEntryId: UUID_B, status: "continues" },
    ];
    expect(plan({ target: { kind: "budget", lineSettings: lines } }).success).toBe(true);
    expect(plan({ target: { kind: "budget", lineSettings: [] } }).success).toBe(true);
    // A line's own amount comes in the saved shape (the change handler takes only the saved
    // amount); any other status, and a line named twice, is not an answer.
    const status = (s: unknown) =>
      plan({ target: { kind: "budget", lineSettings: [{ budgetEntryId: UUID_A, status: s }] } })
        .success;
    expect(status({ kind: "changes", monthlyAmount: 5 })).toBe(true);
    expect(status({ kind: "changes" })).toBe(false);
    expect(status({ kind: "changes", monthlyAmount: 5, note: "x" })).toBe(false);
    expect(status("pauses")).toBe(false);
    expect(plan({ target: { kind: "budget", lineSettings: [lines[0], lines[0]] } }).success).toBe(
      false,
    );
    expect(
      plan({ target: { kind: "budget", lineSettings: [{ budgetEntryId: "x", status: "stops" }] } })
        .success,
    ).toBe(false);
  });

  it("takes the accounts left out of the plan as ids, each once", () => {
    expect(plan({ excludedAccountIds: [UUID_A, UUID_B] }).success).toBe(true);
    expect(plan({ excludedAccountIds: [] }).success).toBe(true);
    expect(plan({ excludedAccountIds: [UUID_A, UUID_A] }).success).toBe(false);
    expect(plan({ excludedAccountIds: ["unresolved"] }).success).toBe(false);
  });

  it("refuses a negative forecast or yearly target, as the form's amount parser does", () => {
    // parseRetirementAmount keeps n >= 0 only: -0.01 fails, 0 is kept.
    expect(plan({ statePensionAnnualForecastGbp: -0.01 }).error?.issues[0]?.path).toEqual([
      "statePensionAnnualForecastGbp",
    ]);
    expect(plan({ statePensionAnnualForecastGbp: 0 }).success).toBe(true);
    expect(plan({ target: { kind: "typed", yearlyAmount: -0.01 } }).success).toBe(false);
    expect(plan({ target: { kind: "typed", yearlyAmount: 0 } }).success).toBe(true);
  });

  it("refuses the fields the plan form does not show, each on its own key", () => {
    for (const [key, value] of [
      ["housingOverride", { kind: "own-outright" }],
      ["cashSavingsNominalRate", 0.03],
      ["realRentGrowthRate", 0.01],
    ] as const) {
      expect(plan({ [key]: value }).error?.issues[0]?.path).toEqual([key]);
    }
  });

  it("lets an agent edit the financial inputs on the profile, by the form's rules", () => {
    expect(
      profile({
        secondIncomeMonthly: 250,
        hasRentalIncome: true,
        rentalIncomeMonthly: 900,
        hasMortgage: true,
        propertyOwnershipShare: 50,
        housingStatus: "mortgage",
        monthlyHousingCost: 1200,
        monthlyOtherOutgoings: 1100,
      }).success,
    ).toBe(true);
    expect(profile({ housingStatus: "castle" }).success).toBe(false);
    expect(profile({ propertyOwnershipShare: 101 }).success).toBe(false);
    // A share of nothing is never saved by the app; every other share in Flump starts at 1%.
    expect(profile({ propertyOwnershipShare: 0 }).success).toBe(false);
    expect(profile({ propertyOwnershipShare: 1 }).success).toBe(true);
    expect(profile({ rentalIncomeMonthly: -1 }).success).toBe(false);
  });

  it("takes the tax pot, the Breathing room target and the order of goals by the form's rules", () => {
    const accepts = (fields: unknown) => profile(fields).success;
    expect(accepts({ taxPotAccountId: UUID_A, taxPotPaymentsOnAccount: true })).toBe(true);
    expect(accepts({ taxPotAccountId: null, breathingRoomTargetMonths: null })).toBe(true);
    expect(accepts({ taxPotAccountId: "acc_1" })).toBe(false);
    expect([1, 120].map((n) => accepts({ breathingRoomTargetMonths: n }))).toEqual([true, true]);
    expect([0, 121].map((n) => accepts({ breathingRoomTargetMonths: n }))).toEqual([false, false]);
    const goal = { kind: "goal", id: UUID_A };
    expect(accepts({ goalOrder: [goal, { kind: "debt", id: UUID_B }] })).toBe(true);
    expect(accepts({ goalOrder: [goal, goal] })).toBe(false);
  });

  it("keeps preferences and the net worth choices refused, each on its own key", () => {
    for (const [key, value] of [
      ["currency", "EUR"],
      ["country", "FR"],
      ["enabledPages", ["budget"]],
      ["customBudgetCategories", ["Pets"]],
      ["onboardingCompleted", true],
      ["checkInDay", 5],
      ["childBenefitChildren", 2],
      ["breathingRoomKeptIncomeIds", []],
      ["partnerMode", true],
      ["netWorthCountsProperty", false],
      ["netWorthCountsStudentLoan", false],
      ["netWorthCountsPension", true],
      // Unused: the mortgage account holds the repayment type the mortgage page reads and writes.
      ["mortgageType", "interest-only"],
    ] as const) {
      expect(PROFILE_FINANCE_FIELDS).not.toContain(key);
      expect(
        AgentUpdateProfileFinanceRequest.safeParse({ [key]: value }).error?.issues[0]?.path,
      ).toEqual([key]);
    }
  });
});

describe("the plan details an agent may propose", () => {
  it.each([
    ["statePensionAge", 67],
    ["statePensionQualifyingYears", 35],
    ["inflationRate", 0.02],
    ["growthRates", { lower: 0.02, middle: 0.04, higher: 0.06 }],
  ])("takes %s, as the form does", (field, value) => {
    expect(plan({ [field]: value }).data).toEqual({ [field]: value });
  });
});
