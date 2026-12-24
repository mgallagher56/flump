// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  AGE_ERROR,
  applyHousingStatusChange,
  birthYearFromAge,
  buildOnboardingSeedJobs,
  deriveOnboardingSummary,
  draftFromValues,
  INITIAL_VALUES,
  inferModules,
  setupReason,
  isInvalidAge,
  isOnboardingFieldShown,
  onboardingProfileUpdate,
  onboardingSteps,
  ownsHome,
  stepHasEntries,
  stepperStates,
  valuesFromProfile,
  withoutClosedAreaAnswers,
  withoutUkAnswers,
  withUkAnswers,
} from "./onboarding.js";
import type { OnboardingArea, OnboardingValues } from "./onboarding.js";
import {
  buildSetupChecklistSteps,
  deriveSetupChecklistFlagsFromRows,
  selectSetupChecklistSteps,
} from "./setup-checklist.js";

const v = (patch: Partial<OnboardingValues>): OnboardingValues => ({ ...INITIAL_VALUES, ...patch });

describe("onboarding age rules", () => {
  it("computes birthYear on integer edges 16..100 and rejects out-of-range or decimal values", () => {
    const now = new Date("2026-05-01T12:00:00Z");
    // By hand: 2026 - 16 = 2010; 2026 - 100 = 1926; 15 and 101 are outside [16, 100].
    expect(birthYearFromAge(16, now)).toBe(2010);
    expect(birthYearFromAge(100, now)).toBe(1926);
    expect(birthYearFromAge(15, now)).toBeUndefined();
    expect(birthYearFromAge(101, now)).toBeUndefined();
    expect(birthYearFromAge(34.5, now)).toBeUndefined();
    expect(isInvalidAge(null)).toBe(false);
    expect(isInvalidAge(15)).toBe(true);
    expect(isInvalidAge(16)).toBe(false);
    expect(AGE_ERROR).toBe("Enter an age between 16 and 100");
  });
});

describe("deriveOnboardingSummary", () => {
  it("computes net take-home surplus, home equity (floored at 0) and starting net worth by hand", () => {
    // By hand:
    //   monthlyTakeHome = 3,200, annualTakeHome = 3,200 * 12 = 38,400
    //   monthlyHousing = 1,150, otherOutgoings = 650 => monthlySurplus = 3,200 - 1,150 - 650 = 1,400
    //   homeEquity = max(0, 320,000 - 210,000) = 110,000
    //   startingNetWorth = cash(8,000) + pension(22,000) + homeEquity(110,000) - debt(3,000) = 137,000
    const summary = deriveOnboardingSummary(
      v({
        incomeMode: "net",
        monthlyTakeHome: 3200,
        taxRegion: "ENGLAND",
        housingStatus: "mortgage",
        monthlyHousingCost: 1150,
        propertyValue: 320_000,
        mortgageBalance: 210_000,
        monthlyOtherOutgoings: 650,
        cashSavings: 8000,
        pensionPot: 22_000,
        unsecuredDebt: 3000,
      }),
    );
    expect(summary.annualTakeHome).toBe(38_400);
    expect(summary.monthlySurplus).toBe(1400);
    expect(summary.homeEquity).toBe(110_000);
    expect(summary.startingNetWorth).toBe(137_000);
    expect(summary.canFinish).toBe(true);
    expect(summary.takeHomeTyped).toBe(true);
    expect(summary.takeHomeNote).toBeNull();
  });

  it("floors negative equity to 0 in summary and returns null surplus when Scottish 2027/28 rates are refused", () => {
    const negativeEq = deriveOnboardingSummary(
      v({
        incomeMode: "gross",
        grossSalary: 40_000,
        taxRegion: "SCOTLAND",
        housingStatus: "mortgage",
        propertyValue: 180_000,
        mortgageBalance: 200_000,
        cashSavings: 1000,
      }),
      { taxYear: "2027/28" },
    );
    expect(negativeEq.homeEquity).toBe(0);
    // startingNetWorth = 1000 + 0 + 0 - 0 = 1000
    expect(negativeEq.startingNetWorth).toBe(1000);
    expect(negativeEq.takeHomeRefusal).toContain("Scottish Income Tax rates for 2027/28");
    expect(negativeEq.monthlySurplus).toBeNull();
    expect(negativeEq.canFinish).toBe(true);
  });
});

describe("form helpers, inferModules, draft & seed jobs", () => {
  it("clears non-applicable fields when housing status changes", () => {
    const mortgage = applyHousingStatusChange(
      v({
        housingStatus: "mortgage",
        monthlyHousingCost: 1200,
        propertyValue: 300_000,
        mortgageBalance: 180_000,
      }),
      "own_outright",
    );
    expect(ownsHome("own_outright")).toBe(true);
    expect(mortgage.monthlyHousingCost).toBeNull();
    expect(mortgage.propertyValue).toBe(300_000);
    expect(mortgage.mortgageBalance).toBeNull();
  });

  it("tracks step entries, stepper states, and inferred modules", () => {
    expect(stepHasEntries("income", v({}))).toBe(false);
    expect(stepHasEntries("income", v({ employmentType: "self-employed" }))).toBe(true);
    expect(stepHasEntries("income", v({ studentLoanPlan: "PLAN_2" }))).toBe(true);
    expect(stepHasEntries("housing", v({ employmentType: "self-employed" }))).toBe(false);
    expect(stepHasEntries("housing", v({}))).toBe(false);
    expect(stepHasEntries("housing", v({ monthlyOtherOutgoings: 0 }))).toBe(true);
    expect(stepperStates({ income: "complete" }, 3)).toEqual({
      income: "complete",
      housing: "skipped",
    });
    expect(
      inferModules(
        v({
          employmentType: "self-employed",
          unsecuredDebt: 500,
          pensionPercent: 3,
          propertyValue: 250_000,
        }),
      ),
    ).toEqual(["accounts", "budget", "savings", "debt", "pension", "mortgage", "tax", "invoicing"]);
  });

  it("inferModules: self-employed adds the invoicing switch, rental income the landlord switch", () => {
    // Owner, 16 Dec 2026: the invoicing switch alone shows Work log and invoicing, so a
    // self-employed answer turns it on with Self Assessment; the profile's rental income fact
    // turns the landlord switch on. Neither shows without its fact.
    expect(inferModules(v({}))).toEqual(["accounts", "budget", "savings"]);
    expect(inferModules(v({}), { hasRentalIncome: false })).toEqual([
      "accounts",
      "budget",
      "savings",
    ]);
    expect(inferModules(v({}), { hasRentalIncome: true })).toEqual([
      "accounts",
      "budget",
      "savings",
      "landlord",
    ]);
    expect(inferModules(v({ employmentType: "self-employed" }))).toEqual([
      "accounts",
      "budget",
      "savings",
      "tax",
      "invoicing",
    ]);
  });

  it("draftFromValues, valuesFromProfile, onboardingProfileUpdate and buildOnboardingSeedJobs preserve contract fields", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    const values = v({
      age: 30,
      incomeMode: "net",
      monthlyTakeHome: 2500,
      taxRegion: "WALES",
      housingStatus: "renting",
      monthlyHousingCost: 900,
      monthlyOtherOutgoings: 400,
    });
    const draft = draftFromValues(values, { employmentAnswered: false, now });
    expect(draft.birthYear).toBe(1996);
    expect(draft.employmentType).toBeUndefined();
    expect(valuesFromProfile({ onboardingCompleted: false, ...draft }, now).age).toBe(30);

    const finish = onboardingProfileUpdate(
      values,
      { monthlyHousing: 900, otherOutgoings: 400 },
      { firstRun: true, now },
    );
    expect(finish.annualSalary).toBeNull();
    expect(finish.monthlyTakeHome).toBe(2500);
    expect(finish.isSalarySacrifice).toBe(false);

    const jobs = buildOnboardingSeedJobs({
      cash: 0,
      pensionPot: 0,
      mortgageBalance: 0,
      propertyValue: 250_000,
      unsecuredDebt: 0,
      monthlyTakeHome: 2500,
      housingStatus: "own_outright",
      monthlyHousing: 0,
      otherOutgoings: 400,
    });
    expect(jobs.filter((j) => j.enabled).map((j) => [j.key, j.endpoint])).toEqual([
      ["account:Home (your estimate)", "/accounts"],
      ["entry:Monthly Take-Home Income", "/budget-entries"],
      ["entry:General living and outgoings", "/budget-entries"],
    ]);
  });

  it("drops a student loan plan string outside the five plans from the draft and the Finish save", () => {
    const now = new Date("2026-06-01T12:00:00Z");
    const summary = { monthlyHousing: 0, otherOutgoings: 0 };
    // Deliberate tightening (spec 9.10i): web once sent any non-"NONE" string; the UI and the
    // backend allow only PLAN_1, PLAN_2, PLAN_4, PLAN_5 and POSTGRAD.
    const unknown = v({ studentLoanPlan: "PLAN_3" });
    expect(draftFromValues(unknown, { now }).studentLoanPlans).toBeUndefined();
    expect(
      onboardingProfileUpdate(unknown, summary, { firstRun: true, now }).studentLoanPlans,
    ).toEqual([]);

    const plan2 = v({ studentLoanPlan: "PLAN_2" });
    expect(draftFromValues(plan2, { now }).studentLoanPlans).toEqual(["PLAN_2"]);
    expect(
      onboardingProfileUpdate(plan2, summary, { firstRun: true, now }).studentLoanPlans,
    ).toEqual(["PLAN_2"]);
  });

  it("does not count a child's money as the person's savings, as web's Home does not", () => {
    const hasSavings = [true, false].map(
      (childMoney) =>
        deriveSetupChecklistFlagsFromRows({
          accounts: [{ type: "Investment", childMoney }],
          budgetEntries: [],
          completedSteps: [],
        }).hasSavings,
    );
    expect(hasSavings).toEqual([false, true]);
  });

  it("selectSetupChecklistSteps and deriveSetupChecklistFlagsFromRows match web Home rules", () => {
    const flags = deriveSetupChecklistFlagsFromRows({
      accounts: [{ type: "Saving" }, { type: "Mortgage" }],
      budgetEntries: [],
      completedSteps: ["budget"],
      currentTaxYearRecordsCount: 0,
    });
    expect(flags).toEqual({
      hasAccounts: true,
      hasBudget: true,
      hasSavings: true,
      hasPension: false,
      hasMortgageAccount: true,
      hasTax: false,
    });
    const steps = selectSetupChecklistSteps({
      ...flags,
      completedSteps: ["budget"],
      enabledPages: ["accounts", "budget", "pension"],
    });
    expect(steps.map((s) => [s.key, s.isComplete])).toEqual([
      ["budget", true],
      ["accounts", true],
      ["pension", false],
    ]);
    expect(buildSetupChecklistSteps({ ...flags, completedSteps: [] })).toHaveLength(6);
  });
});

/** An area check with only the named areas open. */
const openOnly =
  (...open: Array<OnboardingArea>) =>
  (area: OnboardingArea) =>
    open.includes(area);

describe("onboarding and rollout areas", () => {
  const ALL_AREAS: ReadonlyArray<OnboardingArea> = [
    "budget",
    "mortgage",
    "savings",
    "pension",
    "debt",
  ];
  const everyArea = openOnly(...ALL_AREAS);
  const full = v({
    housingStatus: "mortgage",
    monthlyHousingCost: 900,
    monthlyOtherOutgoings: 1100,
    propertyValue: 300_000,
    mortgageBalance: 200_000,
    cashSavings: 5000,
    pensionPot: 15_000,
    pensionPercent: 5,
    isSalarySacrifice: false,
    unsecuredDebt: 2000,
    grossSalary: 40_000,
  });

  it("shows every step while every area is open", () => {
    expect(onboardingSteps(everyArea)).toEqual(["income", "housing", "savings", "review"]);
    expect(withoutClosedAreaAnswers(full, everyArea)).toEqual(full);
  });

  it("drops a step only when none of its answers' areas is open", () => {
    expect(onboardingSteps(openOnly())).toEqual(["income", "review"]);
    expect(onboardingSteps(openOnly("budget"))).toEqual(["income", "housing", "review"]);
    expect(onboardingSteps(openOnly("debt"))).toEqual(["income", "savings", "review"]);
    // An app that does not ask this person what they owe leaves the step empty, so it goes too.
    expect(onboardingSteps(openOnly("debt"), (field) => field === "grossSalary")).toEqual([
      "income",
      "review",
    ]);
  });

  it("asks only for the answers whose area is open", () => {
    const budgetOnly = openOnly("budget");
    expect(isOnboardingFieldShown("monthlyHousingCost", budgetOnly)).toBe(true);
    expect(isOnboardingFieldShown("propertyValue", budgetOnly)).toBe(false);
    expect(isOnboardingFieldShown("grossSalary", openOnly())).toBe(true);
  });

  it("clears every answer for a closed area, so Finish saves no row for it", () => {
    const budgetOnly = openOnly("budget");
    const kept = withoutClosedAreaAnswers(full, budgetOnly);
    const fields = Object.keys(INITIAL_VALUES).filter(
      (key): key is keyof OnboardingValues => key in INITIAL_VALUES,
    );
    expect(fields.length).toBeGreaterThan(10);
    // The pension contribution changes take-home pay itself, so a saved one is kept (not asked).
    const takeHome = new Set<keyof OnboardingValues>(["pensionPercent", "isSalarySacrifice"]);
    for (const field of fields) {
      const keptAnswer = takeHome.has(field) || isOnboardingFieldShown(field, budgetOnly);
      expect(kept[field]).toEqual(keptAnswer ? full[field] : null);
    }
    expect(isOnboardingFieldShown("pensionPercent", budgetOnly)).toBe(false);
    const accounts = buildOnboardingSeedJobs({
      cash: kept.cashSavings ?? 0,
      pensionPot: kept.pensionPot ?? 0,
      mortgageBalance: kept.mortgageBalance ?? 0,
      propertyValue: kept.propertyValue ?? 0,
      unsecuredDebt: kept.unsecuredDebt ?? 0,
      monthlyTakeHome: 2500,
      housingStatus: kept.housingStatus,
      monthlyHousing: 900,
      otherOutgoings: 1100,
    }).filter((job) => job.enabled && job.endpoint !== "/budget-entries");
    expect(accounts).toEqual([]);
  });

  it("asks how the person lives while Mortgage alone is open, so the home can be asked for", () => {
    expect(onboardingSteps(openOnly("mortgage"))).toEqual(["income", "housing", "review"]);
    expect(isOnboardingFieldShown("housingStatus", openOnly("mortgage"))).toBe(true);
    expect(isOnboardingFieldShown("monthlyHousingCost", openOnly("mortgage"))).toBe(false);
  });

  it("leaves a saved spending figure and mortgage answer alone when the housing step went unanswered", () => {
    const update = onboardingProfileUpdate(
      v({ grossSalary: 40_000 }),
      { monthlyHousing: 0, otherOutgoings: 0 },
      { firstRun: false },
    );
    expect(update).not.toHaveProperty("monthlyOtherOutgoings");
    expect(update).not.toHaveProperty("hasMortgage");
    const renting = onboardingProfileUpdate(
      v({ housingStatus: "renting", monthlyOtherOutgoings: 1100 }),
      { monthlyHousing: 0, otherOutgoings: 1100 },
      { firstRun: false },
    );
    expect(renting).toMatchObject({ monthlyOtherOutgoings: 1100, hasMortgage: false });
  });

  it("numbers the stepper over the steps shown", () => {
    expect(stepperStates({}, 2, ["income", "review"])).toEqual({ income: "skipped" });
  });
});

describe("onboarding outside the UK", () => {
  const ukDraft = v({
    incomeMode: "gross",
    grossSalary: 40_000,
    monthlyTakeHome: 2500,
    taxRegion: "SCOTLAND",
    studentLoanPlan: "PLAN_2",
  });

  it("withoutUkAnswers keeps the typed take-home and drops salary, region and loan plan", () => {
    expect(withoutUkAnswers(ukDraft)).toEqual({
      ...ukDraft,
      incomeMode: "net",
      grossSalary: null,
      taxRegion: null,
      studentLoanPlan: "NONE",
    });
  });

  it("saves the take-home and sends no salary, plan or salary sacrifice answer", () => {
    const update = onboardingProfileUpdate(
      withoutUkAnswers(ukDraft),
      { monthlyHousing: 900, otherOutgoings: 400 },
      { firstRun: true, ukRules: false },
    );
    expect(update.monthlyTakeHome).toBe(2500);
    expect(update).not.toHaveProperty("annualSalary");
    expect(update).not.toHaveProperty("studentLoanPlans");
    expect(update.isSalarySacrifice).toBeUndefined();
    expect(update.taxRegion ?? null).toBeNull();
  });

  it("never reads the tax region as missing", () => {
    const values = withoutUkAnswers(ukDraft);
    expect(deriveOnboardingSummary(values, { ukRules: false }).missingRegion).toBe(false);
    expect(deriveOnboardingSummary(values).missingRegion).toBe(true);
  });

  it("a self-employed landlord gets invoicing, but no Self Assessment or landlord section", () => {
    const values = v({ employmentType: "self-employed" });
    expect(inferModules(values, { hasRentalIncome: true, country: "IE" })).toEqual([
      "accounts",
      "budget",
      "savings",
      "invoicing",
    ]);
    expect(inferModules(values, { hasRentalIncome: true, country: "GB" })).toContain("tax");
  });

  it("opens on the typed take-home, even with a UK salary saved", () => {
    const saved = { annualSalary: 40_000, monthlyTakeHome: 2500 };
    expect(valuesFromProfile({ ...saved, country: "IE" })).toMatchObject({ incomeMode: "net" });
    expect(valuesFromProfile({ ...saved, country: "GB" })).toMatchObject({ incomeMode: "gross" });
  });
});

describe("onboarding in the UK", () => {
  it("asks for a salary alone: a take-home typed before is neither shown nor counted", () => {
    const saved = valuesFromProfile({ monthlyTakeHome: 2500, country: "GB" });
    expect(saved).toMatchObject({ incomeMode: "gross", monthlyTakeHome: null });
    const values = withUkAnswers(v({ incomeMode: "net", monthlyTakeHome: 2500 }));
    expect(values).toMatchObject({ incomeMode: "gross", monthlyTakeHome: null });
    expect(deriveOnboardingSummary(values).hasIncome).toBe(false);
  });

  it("says what comes off the salary each month, adding up to it", () => {
    const summary = deriveOnboardingSummary(
      v({
        grossSalary: 36_000,
        taxRegion: "ENGLAND",
        pensionPercent: 5,
        studentLoanPlan: "PLAN_1",
      }),
    );
    const { tax = 0, studentLoan = 0, pension = 0 } = summary.monthlyDeductions ?? {};
    expect(pension).toBe(150);
    expect(studentLoan).toBeGreaterThan(0);
    expect(summary.monthlyTakeHome + tax + studentLoan + pension).toBe(3000);
  });

  it("names no deduction where the take-home is typed or there is no income", () => {
    expect(
      deriveOnboardingSummary(v({ incomeMode: "net", monthlyTakeHome: 2500 })).monthlyDeductions,
    ).toBeNull();
    expect(deriveOnboardingSummary(v({})).monthlyDeductions).toBeNull();
  });
});

describe("setupReason", () => {
  it("says a picked area was picked, whatever was answered", () => {
    expect(setupReason("debt", v({ unsecuredDebt: 900 }), ["debt"])).toBe("picked");
  });

  it("otherwise names the answer that switched it on", () => {
    expect(setupReason("debt", v({}), [])).toBe("owes");
    expect(setupReason("pension", v({}), [])).toBe("pension");
    expect(setupReason("mortgage", v({ housingStatus: "mortgage" }), [])).toBe("mortgage");
    expect(setupReason("mortgage", v({ housingStatus: "own_outright" }), [])).toBe("home");
    expect(setupReason("tax", v({}), [])).toBe("selfEmployed");
    expect(setupReason("landlord", v({}), [])).toBe("rents");
  });
});
