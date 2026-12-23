// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import type { BuildRetirementPlanInputArgs, RetirementSavedPlanInput } from "./retirement-input.js";
import {
  computeRetirementPlan,
  contributionPercentDigits,
  formatEstimateOrNil,
  formatMonthKey,
  formatRuleDate,
  formatSignedEstimate,
  incomeTaxNotes,
  isRetirementSelfEmployed,
  parseRetirementAmount,
  parseRetirementRate,
  parseRetirementWhole,
  PLAN_TO_AGE_LABEL,
  potChartRows,
  potChartSummary,
  potChartYearFigure,
  retirementArgsFromRows,
  retirementArgsFromSaved,
  retirementFormMessage,
  retirementPlanFormSeed,
  retirementPlanSaveBody,
  retirementPlanVersion,
  retirementRatePercent,
  retirementRateText,
  retirementSaveMessages,
  retirementWholePounds,
  retirementWorkplaceSalaryNotSet,
  selectRetirementPage,
  selectRetirementScenario,
  selfEmployedPensionLines,
  taxYearInSentence,
  UNTIL_AGE_PREFIX,
  untilAgeText,
  unusedPensionSavingsLines,
  unusedPensionSavingsNotice,
  WORKPLACE_SALARY_NOT_SET_TEXT,
  workplaceNote,
} from "./retirement-page.js";
import type { RetirementPlanForm, RetirementScenarioValues } from "./retirement-page.js";
import type { RetirementPlanResult } from "./retirement.js";
import { formatEstimate } from "./round-estimate.js";
import {
  UK_PENSION_INHERITANCE_RULES,
  UK_SELF_EMPLOYED_PENSION_RULES,
} from "./uk-pension-death-rules.js";

/**
 * The Retirement plan page's rules (E12 S21 PR A), moved from web's page unchanged. Web's results
 * before the move are pinned by `retirementPage.characterisation.test.tsx` in apps/web; here each
 * moved sum, rounding, clamp and choice has a value worked out by hand beside it.
 */

/** A plain pound formatter for the tests: whole pounds with commas, the sign where it falls. */
const pounds = (n: number) => `£${Math.round(n).toLocaleString("en-GB")}`;

const NOW = new Date("2026-11-17T12:00:00Z");

// Real growth 0% (2% growth, 2% inflation), so the pots are simple to work out.
const PLAN: RetirementSavedPlanInput = {
  retirementAge: 60,
  planToAge: 80,
  target: { kind: "typed", yearlyAmount: 20_000 },
  housingOverride: null,
  statePensionAge: 67,
  statePensionAnnualForecastGbp: 11_000,
  statePensionQualifyingYears: null,
  growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 },
  inflationRate: 0.02,
  cashSavingsNominalRate: 0.02,
  realRentGrowthRate: 0,
  excludedAccountIds: [],
};

const ARGS: BuildRetirementPlanInputArgs = {
  plan: PLAN,
  birthYear: 1966, // 60 in 2026
  now: NOW,
  housingStatus: "own_outright",
  accounts: [
    { id: "pen", name: "Workplace pension", type: "Pension", balance: 100_000 },
    { id: "isa", name: "", type: "ISA", balance: 0 },
  ],
  budgetEntries: [],
};

const pageOf = (args: BuildRetirementPlanInputArgs = ARGS, accountDetails = []) =>
  selectRetirementPage({ planArgs: args, accountDetails, formatPounds: pounds });

const scenarioOf = (
  args: BuildRetirementPlanInputArgs,
  change: Partial<RetirementScenarioValues> = {},
  { isModified = true, contributionEdited = false } = {},
) => {
  const page = pageOf(args);
  return selectRetirementScenario({
    page,
    planArgs: args,
    values: { ...page.scenarioSeed, ...change },
    isModified,
    contributionEdited,
    now: NOW,
    formatPounds: pounds,
  });
};

const FORM: RetirementPlanForm = {
  retirementAge: "62",
  planToAge: "90",
  statePensionAge: "67",
  qualifyingYears: "",
  forecast: "£11,500",
  targetMode: "typed",
  typedTarget: "",
  lineStatuses: {},
  lower: "2",
  middle: "4.5",
  higher: "7",
  inflation: "2.75",
  excludedAccountIds: ["isa"],
  spendingSteps: [],
  finalSalaryPensions: [],
};

/** The first check a form fails, or null when it would save. */
const checkError = (change: Partial<RetirementPlanForm>): string | null => {
  const result = retirementPlanSaveBody({ ...FORM, ...change }, []);
  return "error" in result ? result.error : null;
};

/** June 2027 is in 2027/28, which has no Scottish rates; born 1967, so 60 then. */
const REFUSED: BuildRetirementPlanInputArgs = {
  ...ARGS,
  now: new Date("2027-06-01T12:00:00Z"),
  birthYear: 1967,
  taxRegion: "SCOTLAND",
};

/** The income tax part of a worked-out plan. */
const taxOf = (args: BuildRetirementPlanInputArgs): RetirementPlanResult["tax"] => {
  const plan = computeRetirementPlan(args).plan;
  if (!plan) {
    throw new Error("the fixture has no plan");
  }
  return plan.tax;
};

describe("formatting", () => {
  it("whole pounds round to the nearest pound, with a hyphen before a negative", () => {
    expect(retirementWholePounds(1234.5)).toBe("£1,235");
    expect(retirementWholePounds(0)).toBe("£0");
    expect(retirementWholePounds(-4.6)).toBe("-£5");
    expect(retirementWholePounds(-1)).toBe("-£1");
  });

  it("an estimate is three significant figures with ~, and an exact nothing reads £0", () => {
    // 205,628 to three significant figures is 206,000.
    expect(formatEstimate(205_628, pounds)).toBe("~£206,000");
    expect(formatEstimateOrNil(0.4, pounds)).toBe("£0");
    expect(formatEstimateOrNil(-0.4, pounds)).toBe("£0");
    // 0.6 rounds to £1, so it is an estimate.
    expect(formatEstimateOrNil(0.6, pounds)).toBe("~£1");
    expect(formatEstimateOrNil(13_852, pounds)).toBe("~£13,900");
  });

  it("a signed change carries + or a minus sign, and none when it rounds to nothing", () => {
    // 1,234 to three significant figures is 1,230.
    expect(formatSignedEstimate(1234, pounds)).toBe("+~£1,230");
    expect(formatSignedEstimate(-800.4, pounds)).toBe("−~£800");
    expect(formatSignedEstimate(0.3, pounds)).toBe("~£0");
  });

  it("rates show as percentages to at most two places", () => {
    expect(retirementRatePercent(0.045)).toBe("4.5%");
    expect(retirementRatePercent(0.0525)).toBe("5.25%");
    expect(retirementRatePercent(0.07)).toBe("7%");
    expect(retirementRatePercent(0.123456)).toBe("12.35%");
    expect(retirementRateText(0.025)).toBe("2.5");
  });

  it("months, tax years and contribution digits read as words", () => {
    expect(formatMonthKey("2026-10")).toBe("October 2026");
    expect(formatMonthKey("2026-01")).toBe("January 2026");
    expect(formatMonthKey("2026-00")).toBe("2026-00");
    expect(formatMonthKey("soon")).toBe("soon");
    expect(taxYearInSentence("2026/27")).toBe("2026 to 2027");
    expect(taxYearInSentence("next")).toBe("next");
    expect(contributionPercentDigits(5)).toBe(0);
    expect(contributionPercentDigits(5.5)).toBe(1);
  });
});

describe("the saved rows into the builder", () => {
  it("keeps a whole-number birth year only, and maps every saved fact", () => {
    const data = {
      userProfile: {
        birthYear: 1980,
        housingStatus: "renting",
        monthlyHousingCost: 900,
        employmentType: "employed",
        annualSalary: 40_000,
        pensionPercent: 5,
        pensionEmployerPercent: 3,
        isSalarySacrifice: false,
        taxRegion: "SCOTLAND",
      },
      accounts: [],
      budgetEntries: [],
      retirementPlan: PLAN,
    };
    const args = retirementArgsFromSaved(data, NOW);
    expect(args.birthYear).toBe(1980);
    expect(args.now).toBe(NOW);
    expect(args.plan).toBe(PLAN);
    expect(args.housingStatus).toBe("renting");
    expect(args.monthlyHousingCostGbp).toBe(900);
    expect(args.taxRegion).toBe("SCOTLAND");
    expect(args.workplacePension).toMatchObject({
      annualSalary: 40_000,
      employeePercent: 5,
      employerPercent: 3,
    });
    expect(
      retirementArgsFromSaved(
        { ...data, userProfile: { ...data.userProfile, birthYear: 1980.5 } },
        NOW,
      ).birthYear,
    ).toBeNull();
    // Self-employed has no workplace pension, whatever is saved.
    expect(
      retirementArgsFromSaved(
        { ...data, userProfile: { ...data.userProfile, employmentType: "self-employed" } },
        NOW,
      ).workplacePension,
    ).toBeNull();
    const empty = retirementArgsFromSaved({ ...data, userProfile: null }, NOW);
    expect(empty).toMatchObject({
      birthYear: null,
      housingStatus: null,
      monthlyHousingCostGbp: null,
      taxRegion: null,
      workplacePension: null,
    });
  });

  it("reads the API's budget rows through budgetEntryFromRow", () => {
    const args = retirementArgsFromRows(
      {
        userProfile: null,
        accounts: [],
        retirementPlan: null,
        budgetEntries: [
          { id: "food", category: "essentials", name: "Food", amount: "450.5" },
          { category: "fun", name: "Cinema", amount: 30 },
        ],
      },
      NOW,
    );
    // The text amount reads as 450.5; the row with no id takes its place, "budget-1".
    expect(args.budgetEntries?.map((e) => [e.id, e.amount, e.frequency])).toEqual([
      ["food", 450.5, "monthly"],
      ["budget-1", 30, "monthly"],
    ]);
  });

  it("a rate saved with no salary is the salary-not-set case, never for the self-employed", () => {
    expect(retirementWorkplaceSalaryNotSet(null)).toBe(false);
    const profile = { employmentType: "employed", annualSalary: null, pensionPercent: 5 };
    expect(retirementWorkplaceSalaryNotSet(profile)).toBe(true);
    expect(retirementWorkplaceSalaryNotSet({ ...profile, annualSalary: 30_000 })).toBe(false);
    expect(retirementWorkplaceSalaryNotSet({ ...profile, employmentType: "self-employed" })).toBe(
      false,
    );
    expect(isRetirementSelfEmployed({ employmentType: "self-employed" })).toBe(true);
    expect(isRetirementSelfEmployed({ employmentType: "employed" })).toBe(false);
    expect(isRetirementSelfEmployed(null)).toBe(false);
  });

  it("the version is the saved time, quoted, and none before the first save", () => {
    expect(retirementPlanVersion("2026-11-16T10:00:00.000Z")).toBe('"2026-11-16T10:00:00.000Z"');
    expect(retirementPlanVersion(null)).toBeNull();
    expect(retirementPlanVersion("")).toBeNull();
  });
});

describe("build then calculate", () => {
  it("fails soft: missing facts give no plan, an engine error gives failed", () => {
    const missing = computeRetirementPlan({ ...ARGS, birthYear: null });
    expect(missing.plan).toBeNull();
    expect(missing.failed).toBe(false);
    const failed = computeRetirementPlan({ ...ARGS, plan: { ...PLAN, inflationRate: -1.5 } });
    expect(failed.plan).toBeNull();
    expect(failed.failed).toBe(true);
    const ok = computeRetirementPlan(ARGS);
    expect(ok.failed).toBe(false);
    // £100,000 over 20 years at real 0% is £5,000 a year.
    expect(ok.plan?.annualPensionWithdrawalGbp.middle).toBeCloseTo(5000, 6);
  });
});

describe("the saved figures", () => {
  it("the hero, header line and strip, after income tax", () => {
    const page = pageOf();
    expect(page.subtitle).toBe("Estimates in today's prices, after income tax.");
    expect(page.refusalLine).toBeNull();
    // £5,000 a year from 60: 25% tax-free leaves £3,750 taxed, under the £12,570 allowance.
    expect(page.hero).toEqual({
      label: "Estimated yearly income from age 60",
      value: "~£5,000",
      subline: "Your target: £20,000 a year.",
      explain:
        "Built from the accounts that count towards retirement, your State Pension details, after income tax and before housing costs, in today's prices, if investments grow 2% a year.",
      emptyPrompt: null,
      emptyAction: null,
    });
    expect(page.caseLabels).toEqual({
      lower: "2% a year",
      middle: "2% a year",
      higher: "2% a year",
    });
    // From 67: £3,750 + £11,000 = £14,750 taxed; (14,750 - 12,570) x 20% = £436. The State
    // Pension alone is under the allowance, so pensions carry it: 5,000 - 436 = 4,564 (~£4,560).
    expect(page.strip).toEqual([
      {
        key: "sp",
        label: "State Pension",
        value: "£11,000",
        subtext: "A year from age 67, after income tax",
      },
      {
        key: "pensions",
        label: "From pensions",
        value: "~£4,560",
        subtext: "A year from age 67 after income tax, if investments grow 2% a year",
      },
      {
        key: "isa-savings",
        label: "From ISAs and savings",
        value: "£0",
        subtext: "A year, if investments grow 2% a year",
      },
      {
        key: "housing",
        label: "Housing in retirement",
        value: "£0",
        subtext: "No rent or mortgage payments",
      },
    ]);
  });

  it("before tax when Scottish rates are not published, said in each place", () => {
    // June 2027 is in 2027/28, which has no Scottish rates; born 1967, so 60 then.
    const page = pageOf({
      ...ARGS,
      now: new Date("2027-06-01T12:00:00Z"),
      birthYear: 1967,
      taxRegion: "SCOTLAND",
    });
    expect(page.subtitle).toBe("Estimates in today's prices, before tax.");
    expect(page.hero.label).toBe("Estimated yearly income before tax from age 60");
    expect(page.hero.explain).toContain("before tax and before housing costs, in today's prices");
    expect(page.refusalLine).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year. The figures here are before income tax.",
    );
    // Before tax: £5,000 a year from pensions; the State Pension's own age, 67.
    expect(page.strip?.[0]?.subtext).toBe("A year from age 67, before tax");
    expect(page.strip?.[1]).toMatchObject({
      value: "~£5,000",
      subtext: "A year before tax, if investments grow 2% a year",
    });
  });

  it("no State Pension shows the line and action, never £0", () => {
    const page = pageOf({ ...ARGS, plan: { ...PLAN, statePensionAge: null } });
    expect(page.strip?.[0]).toEqual({
      key: "sp",
      label: "State Pension",
      value: "Not included yet",
      subtext: "Your State Pension age is missing.",
      missing: { field: "statePensionAge", label: "Add your State Pension age" },
    });
    // The age is saved, so only the amount is asked for.
    const ageOnly = { ...PLAN, statePensionAge: 67, statePensionAnnualForecastGbp: null };
    expect(pageOf({ ...ARGS, plan: ageOnly }).strip?.[0]).toMatchObject({
      value: "Not included yet",
      subtext: "Your forecast amount is missing.",
      missing: { field: "forecast", label: "Add your State Pension forecast" },
    });
    expect(pageOf().strip?.[0]).not.toHaveProperty("missing");
  });

  it("says housing is not taken off the headline, and that the target leaves it out", () => {
    // Rent of £1,000 a month is in the plan, but not in the headline income.
    const renting = { ...ARGS, housingStatus: "renting" as const, monthlyHousingCostGbp: 1000 };
    expect(pageOf(renting).hero.subline).toBe(
      "Your housing costs are not taken off, so count them in your target of £20,000 a year.",
    );
    expect(pageOf({ ...renting, plan: { ...PLAN, target: null } }).hero.subline).toBe(
      "Your housing costs are not taken off. No target set yet.",
    );
    expect(pageOf({ ...ARGS, plan: { ...PLAN, target: null } }).hero.subline).toBe(
      "No target set yet.",
    );
  });

  it("a target from budget lines already includes housing", () => {
    // Food at £500 a month is £6,000 a year, and rent at £1,000 a month adds £12,000.
    const page = pageOf({
      ...ARGS,
      housingStatus: "renting",
      monthlyHousingCostGbp: 1000,
      plan: { ...PLAN, target: { kind: "budget", lineSettings: [] } },
      budgetEntries: [
        {
          id: "food",
          name: "Food",
          category: "essentials",
          amount: 500,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
        },
      ],
    });
    expect(page.hero.subline).toBe(
      "Your housing costs are not taken off. Your target of £18,000 a year includes them.",
    );
  });

  it("says a budget target averages housing that stops part way through retirement", () => {
    // Retiring at 62 in 2043 and planning to 90. The mortgage runs 250 months from 2026, so it is
    // paid for part of retirement only, and the target holds its cost spread over all 28 years.
    const page = pageOf({
      ...ARGS,
      birthYear: 1981,
      plan: {
        ...PLAN,
        retirementAge: 62,
        planToAge: 90,
        target: { kind: "budget", lineSettings: [] },
      },
      housingStatus: "mortgage",
      accounts: [
        ...ARGS.accounts,
        {
          id: "home",
          name: "Home loan",
          type: "Mortgage",
          balance: -200_000,
          termMonths: 250,
          interestRate: 4,
          monthlyContribution: 1000,
        },
      ],
      budgetEntries: [
        {
          id: "food",
          name: "Food",
          category: "essentials",
          amount: 500,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
        },
      ],
    });
    expect(page.hero.subline).toMatch(
      /^Your housing costs are not taken off\. Your target of £[\d,]+ a year includes them, averaged over your retirement\.$/,
    );
  });

  it("the mortgage end age is rounded up; renting is for life; an early end is named", () => {
    const mortgaged = (termMonths: number): BuildRetirementPlanInputArgs => ({
      ...ARGS,
      birthYear: 1981, // 45 in 2026
      plan: { ...PLAN, retirementAge: 62, planToAge: 90 },
      housingStatus: "mortgage",
      accounts: [
        ...ARGS.accounts,
        {
          id: "home",
          name: "Home loan",
          type: "Mortgage",
          balance: -150_000,
          interestRate: 4,
          termMonths,
          monthlyContribution: 900,
        },
      ],
    });
    // 45 + 250 / 12 = 65.83, which reads "until age 66".
    expect(pageOf(mortgaged(250)).strip?.[3]?.subtext).toBe(
      "Mortgage payments a year, until age 66",
    );
    // 45 + 120 / 12 = 55, before retirement at 62.
    expect(pageOf(mortgaged(120)).strip?.[3]?.subtext).toBe("Your mortgage ends before you retire");
    expect(
      pageOf({ ...ARGS, housingStatus: "renting", monthlyHousingCostGbp: 1000 }).strip?.[3],
    ).toMatchObject({ value: "~£12,000", subtext: "Rent a year, for life" });
    expect(
      pageOf({ ...ARGS, housingStatus: "living_with_family", monthlyHousingCostGbp: 300 })
        .strip?.[3]?.subtext,
    ).toBe("A year, from your own housing figure");
  });

  it("each missing fact is named, with where to add it", () => {
    const noBirth = pageOf({ ...ARGS, birthYear: null, plan: { ...PLAN, retirementAge: null } });
    expect(noBirth.hero).toMatchObject({
      label: "Estimated yearly income in retirement",
      value: null,
      emptyPrompt: "To see an estimate, add your year of birth and your retirement age.",
      emptyAction: "addBirthYear",
    });
    expect(noBirth.strip).toBeNull();
    expect(pageOf({ ...ARGS, plan: { ...PLAN, planToAge: null } }).hero).toMatchObject({
      emptyPrompt: "To see an estimate, add how long your money should last.",
      emptyAction: "addPlanDetails",
    });
    expect(
      pageOf({
        ...ARGS,
        birthYear: null,
        plan: { ...PLAN, retirementAge: null, planToAge: null },
      }).hero.emptyPrompt,
    ).toBe(
      "To see an estimate, add your year of birth, your retirement age and how long your money should last.",
    );
    const failed = pageOf({ ...ARGS, plan: { ...PLAN, inflationRate: -1.5, target: null } });
    expect(failed.hero).toMatchObject({
      value: null,
      subline: "No target set yet.",
      emptyPrompt:
        "The estimate cannot be worked out from your saved details. Check your plan details below.",
      emptyAction: null,
    });
  });

  it("the latest check-in's counted total, saying when a balance is carried forward", () => {
    const page = selectRetirementPage({
      planArgs: ARGS,
      accountDetails: [
        { accountId: "pen", year: 2026, month: 9, value: 115_000 },
        { accountId: "isa", year: 2026, month: 9, value: 29_000 },
        { accountId: "pen", year: 2026, month: 10, value: 120_000 },
      ],
      formatPounds: pounds,
    });
    // October: £120,000 recorded and the ISA's £29,000 carried from September.
    expect(page.countedLine).toBe("October 2026: £149,000 (includes balances carried forward)");
    const both = selectRetirementPage({
      planArgs: ARGS,
      accountDetails: [
        { accountId: "pen", year: 2026, month: 10, value: 120_000 },
        { accountId: "isa", year: 2026, month: 10, value: 1000 },
      ],
      formatPounds: pounds,
    });
    expect(both.countedLine).toBe("October 2026: £121,000");
    expect(pageOf().countedLine).toBeNull();
  });

  it("lists the accounts that can count, and a joint budget line at the person's share", () => {
    const page = pageOf({
      ...ARGS,
      budgetEntries: [
        {
          id: "food",
          category: "essentials",
          name: "Food",
          amount: 400,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
        },
        {
          id: "energy",
          category: "bills",
          name: "Energy",
          amount: 160,
          frequency: "monthly",
          isIncome: false,
          isEssential: false,
          ownership: "joint",
          sharePercent: 50,
        },
      ],
    });
    expect(page.accounts).toEqual([
      { id: "pen", label: "Workplace pension", hint: "Pension, £100,000" },
      // No name: the type stands in.
      { id: "isa", label: "ISA", hint: "ISA, £0" },
    ]);
    // 50% of £160 is £80.
    expect(page.budgetLines.map((l) => l.amountText)).toEqual([
      "£400 / monthly",
      "£80 / monthly, your 50% share",
    ]);
  });

  it("seeds the what-if from the saved plan and rate, and falls back without a plan", () => {
    const workplace = {
      annualSalary: 40_000,
      employeePercent: 6,
      employerPercent: 4,
      useQualifyingEarnings: true,
    };
    const page = pageOf({ ...ARGS, workplacePension: workplace });
    expect(page.scenarioSeed).toEqual({
      retirementAge: 60,
      planToAge: 80,
      extraMonthly: 0,
      employeePercent: 6,
      useQualifyingEarnings: true,
      growthCase: "middle",
      withdrawalMethod: "ufpls",
      lowerPayFromAge: null,
      lowerPayYearly: null,
    });
    expect(page.savedEmployeePercent).toBe(6);
    expect(pageOf().scenarioSeed.employeePercent).toBe(0);
    expect(pageOf().scenarioSeed.useQualifyingEarnings).toBe(false);
    const none = pageOf({ ...ARGS, plan: { ...PLAN, retirementAge: null } });
    expect([none.currentAge, none.savedRetirementAge, none.savedPlanToAge]).toEqual([60, 60, 61]);
    expect([none.scenarioSeed.retirementAge, none.scenarioSeed.planToAge]).toEqual([0, 0]);
    // No plan saved and none worked out: the default band (2%, 5%, 8%) and 2% inflation.
    const blank = pageOf({ ...ARGS, birthYear: null, plan: null });
    expect(blank.growthRates).toEqual({ lower: 0.02, middle: 0.05, higher: 0.08 });
    expect(blank.inflationRate).toBe(0.02);
    expect(blank.currentAge).toBe(0);
    const savedOnly = pageOf({
      ...ARGS,
      birthYear: null,
      plan: {
        ...PLAN,
        growthRates: { lower: 0.01, middle: 0.03, higher: 0.06 },
        inflationRate: 0.03,
      },
    });
    expect(savedOnly.caseLabels.higher).toBe("6% a year");
    expect(savedOnly.inflationRate).toBe(0.03);
  });
});

describe("the what-if", () => {
  const workplace = {
    annualSalary: 40_000,
    employeePercent: 6,
    employerPercent: 4,
    isSalarySacrifice: true,
    passEmployerNi: true,
  };

  it("clamps the plan-to age to the retirement age plus one", () => {
    const s = scenarioOf(ARGS, { retirementAge: 66, planToAge: 60 });
    // 66 + 1 = 67.
    expect(s.planToAge).toBe(67);
    expect(s.result?.planToAge).toBe(67);
    expect(s.summary).toBe("Your illustration: retiring at 66, money lasting until age 67.");
    expect(s.basis).toBe(
      "Starting from your saved plan: retiring at 60, money lasting until age 80.",
    );
    expect(scenarioOf(ARGS, { retirementAge: 66, planToAge: 68 }).planToAge).toBe(68);
    expect(scenarioOf(ARGS, {}, { isModified: false }).summary).toBe(
      "Starting from your saved plan: retiring at 60, money lasting until age 80.",
    );
  });

  it("bounds each input: ages from today to 80 and 105, or past the saved ones", () => {
    const s = scenarioOf({ ...ARGS, workplacePension: workplace }, { retirementAge: 62 });
    expect(s.bounds).toEqual({
      retirementAge: { min: 60, max: 80, step: 1 },
      planToAge: { min: 63, max: 105, step: 1 },
      contribution: { min: 0, max: 40, step: 0.5 },
      extraMonthly: { min: 0, max: 5000, step: 50 },
    });
    const late = scenarioOf({
      ...ARGS,
      plan: { ...PLAN, retirementAge: 85, planToAge: 110 },
      workplacePension: { ...workplace, employeePercent: 45 },
    });
    expect(late.bounds.retirementAge.max).toBe(85);
    expect(late.bounds.planToAge.max).toBe(110);
    expect(late.bounds.contribution.max).toBe(45);
  });

  it("the contribution helper follows the basis, and says when it is edited", () => {
    const args = { ...ARGS, workplacePension: workplace };
    // 6% of £40,000 = £2,400 a year, £200 a month.
    expect(scenarioOf(args).contributionHelper).toBe("About £200 a month.");
    expect(scenarioOf(args, {}, { contributionEdited: true }).contributionHelper).toBe(
      "About £200 a month. Edited. Not saved.",
    );
    // Pay that counts: (40,000 - 6,240) x 6% = 2,025.60 a year, £168.80 a month, about £169.
    expect(scenarioOf(args, { useQualifyingEarnings: true }).contributionHelper).toBe(
      "About £169 a month.",
    );
    expect(scenarioOf(ARGS).contributionHelper).toBeUndefined();
    expect(scenarioOf(args, { employeePercent: 6.5 }).contributionDigits).toBe(1);
    expect(scenarioOf(args).qualifyingEarningsTip).toBe(
      "Counts only pay between £6,240 and £50,270 a year.",
    );
  });

  it("the result, its row from State Pension age and the target sentence", () => {
    const s = scenarioOf(ARGS, {}, { isModified: false });
    expect(s.resultLabel).toBe("Estimated yearly income from age 60");
    expect(s.resultFigure).toBe("~£5,000");
    // From 67: 5,000 + 11,000 = 16,000 less the £436 above is 15,564, ~£15,600.
    expect(s.row).toEqual({ label: "From State Pension age (67)", value: "~£15,600 a year" });
    // 5,000 - 20,000 = -15,000; no tax in the first year (£3,750 taxed, under the allowance).
    expect(s.note).toBe(
      "Your target: £20,000 a year. Difference: −~£15,000 a year. Estimated income tax: £0 a year.",
    );
    expect(scenarioOf({ ...ARGS, plan: { ...PLAN, target: null } }).note).toBe(
      "Add your own yearly target in your plan details to compare. Estimated income tax: £0 a year.",
    );
    // State Pension from the retirement age itself: no separate row.
    expect(scenarioOf({ ...ARGS, plan: { ...PLAN, statePensionAge: 60 } }).row).toBeUndefined();
  });

  it("the change from the saved plan, hidden when it rounds to £0", () => {
    // Moved but the same figures: a change of £0 is not shown.
    expect(scenarioOf(ARGS, {}, { isModified: true }).note).not.toContain("Change from");
    // To 100: £100,000 over 40 years is £2,500, so 2,500 - 5,000 = -2,500.
    const s = scenarioOf(ARGS, { planToAge: 100 });
    expect(s.note).toBe(
      "Your target: £20,000 a year. Difference: −~£17,500 a year. Estimated income tax: £0 a year. Change from your saved plan: −~£2,500 a year.",
    );
    // Not modified: never a change line, even for other figures.
    expect(scenarioOf(ARGS, { planToAge: 100 }, { isModified: false }).note).not.toContain(
      "Change from",
    );
  });

  it("a lump sum takes 25% at retirement, and the rest is taken evenly", () => {
    const s = scenarioOf(ARGS, { withdrawalMethod: "lumpSum" });
    // 25% of £100,000 is £25,000; £75,000 over 20 years is £3,750 a year, untaxed under £12,570.
    expect(s.note).toContain(" Tax-free lump sum at age 60: ~£25,000.");
    expect(s.resultFigure).toBe("~£3,750");
    expect(s.note).toContain("Change from your saved plan: −~£1,250 a year.");
  });

  it("names the annual allowance only when more than it is paid in", () => {
    const rich = {
      ...ARGS,
      birthYear: 1981,
      workplacePension: { annualSalary: 160_000, employeePercent: 40, employerPercent: 3 },
    };
    // 40% + 3% of £160,000 is £68,800 a year, more than the £60,000 allowance.
    expect(scenarioOf(rich).note).toContain(
      " In this illustration £68,800 a year is paid into pensions. The standard annual allowance is £60,000.",
    );
    // 34% + 3% of £160,000 is £59,200: under.
    expect(scenarioOf(rich, { employeePercent: 34 }).note).not.toContain("annual allowance");
  });

  it("draws the chart from three years of pots", () => {
    // Born 1966 and retiring now: one point. Born 1968, retiring at 60: 58, 59 and 60.
    expect(scenarioOf(ARGS).showChart).toBe(false);
    expect(scenarioOf({ ...ARGS, birthYear: 1968 }).showChart).toBe(true);
    expect(scenarioOf({ ...ARGS, birthYear: 1967 }).showChart).toBe(false);
  });

  it("the extra monthly contribution applies only without a saved salary", () => {
    // £100 a month for 2 years from 58 is £2,400 more in the pot.
    const s = scenarioOf({ ...ARGS, birthYear: 1968 }, { extraMonthly: 100 });
    expect(s.result?.projectedPotAtRetirementGbp.middle).toBeCloseTo(102_400, 0);
    const withSalary = scenarioOf(
      {
        ...ARGS,
        birthYear: 1968,
        workplacePension: { ...workplace, employeePercent: 0, employerPercent: 0 },
      },
      { extraMonthly: 100 },
    );
    expect(withSalary.result?.projectedPotAtRetirementGbp.middle).toBeCloseTo(100_000, 0);
  });

  it("no saved plan: no what-if at all", () => {
    const s = scenarioOf({ ...ARGS, birthYear: null });
    expect(s.result).toBeNull();
    expect(s.computed).toBeNull();
    expect(s.resultFigure).toBeUndefined();
    expect(s.drawer).toBeNull();
    expect(s.showChart).toBe(false);
  });
});

describe("the drawer", () => {
  it("the growth band, the State Pension and the cases", () => {
    const drawer = scenarioOf({
      ...ARGS,
      plan: {
        ...PLAN,
        growthRates: { lower: 0.02, middle: 0.045, higher: 0.06 },
        inflationRate: 0.025,
      },
    }).drawer;
    expect(drawer?.growthBandLine).toBe(
      "Growth band: 2%, 4.5% and 6% a year before inflation, with 2.5% inflation. These are a reference for three cases, not a prediction. Figures are in today's prices, after income tax.",
    );
    expect(drawer?.statePensionLine).toBe(
      "State Pension: £11,000 a year from age 67, at 2026/27 rates.",
    );
    expect(drawer?.caseIncomeHeading).toBe("Yearly income after tax");
    expect(drawer?.caseRows.map((r) => r.label)).toEqual(["2% a year", "4.5% a year", "6% a year"]);
    expect(
      scenarioOf({ ...ARGS, plan: { ...PLAN, statePensionAge: null } }).drawer?.statePensionLine,
    ).toBe(
      "State Pension is not included yet. Add your State Pension age and a forecast or qualifying years to include it.",
    );
  });

  it("each year with its tax, and the tax columns at £0 when income tax is refused", () => {
    const drawer = scenarioOf(ARGS).drawer;
    // 60: £5,000 before tax, no tax, no housing. 67: £16,000, £436 tax, £15,564 after tax.
    expect(drawer?.taxed).toBe(true);
    expect(drawer?.yearRows[0]).toMatchObject({
      age: 60,
      beforeTax: "~£5,000",
      tax: "£0",
      afterTax: "~£5,000",
      housing: "£0",
      afterHousing: "~£5,000",
    });
    expect(drawer?.yearRows[7]).toMatchObject({
      age: 67,
      taxGbp: 436,
      tax: "~£436",
      afterTax: "~£15,600",
    });
    const refused = scenarioOf({
      ...ARGS,
      now: new Date("2027-06-01T12:00:00Z"),
      birthYear: 1967,
      taxRegion: "SCOTLAND",
    }).drawer;
    expect(refused?.taxed).toBe(false);
    expect(refused?.caseIncomeHeading).toBe("Yearly income before tax");
    expect(refused?.yearRows[0]).toMatchObject({
      taxGbp: 0,
      afterTaxGbp: 0,
      afterHousingGbp: 5000,
    });
    expect(refused?.growthBandLine).toContain("Figures are in today's prices, before tax.");
  });

  it("the workplace pension line and its link", () => {
    const set = {
      annualSalary: 45_000,
      employeePercent: 5,
      employerPercent: 3,
      isSalarySacrifice: true,
      passEmployerNi: true,
    };
    const drawer = scenarioOf({ ...ARGS, workplacePension: set }).drawer;
    expect(drawer?.workplaceLine).toBe(
      "Workplace pension: 5% from you and 3% from your employer, of your saved salary of £45,000, from your pension details. Through salary sacrifice, your employer also adds the National Insurance it saves.",
    );
    expect(drawer?.workplaceLinkLabel).toBe("Change them on the Pension page");
    const noNi = scenarioOf({
      ...ARGS,
      workplacePension: { ...set, passEmployerNi: false },
    }).drawer;
    expect(noNi?.workplaceLine).not.toContain("National Insurance");
    const notSet = scenarioOf({
      ...ARGS,
      workplacePension: { ...set, notSet: ["pensionEmployerPercent"] },
    }).drawer;
    expect(notSet?.workplaceLinkLabel).toBe("Add your rates on the Pension page");
    expect(scenarioOf(ARGS).drawer?.workplaceLine).toBeNull();
    expect(scenarioOf(ARGS).drawer?.workplaceLinkLabel).toBeNull();
  });

  it("workplaceNote names a rate that is not set, never a stand-in", () => {
    const w = { annualSalary: 30_000, employeePercent: 4, employerPercent: 3.5 };
    expect(workplaceNote(w)).toBe(
      "Workplace pension: 4% from you and 3.5% from your employer, of your saved salary of £30,000, from your pension details.",
    );
    expect(workplaceNote({ ...w, notSet: ["pensionEmployerPercent"] })).toBe(
      "Workplace pension: your employer's contribution is not set, so it is not included. 4% from you, of your saved salary of £30,000, is included.",
    );
    expect(workplaceNote({ ...w, notSet: ["pensionPercent"] })).toBe(
      "Workplace pension: your contribution is not set, so it is not included. 3.5% from your employer, of your saved salary of £30,000, is included.",
    );
    expect(workplaceNote({ ...w, notSet: ["pensionPercent", "pensionEmployerPercent"] })).toBe(
      "Workplace pension: your contribution and your employer's are not set, so they are not included.",
    );
  });

  it("the income tax lines: tax year, region and how tax-free cash is taken", () => {
    // No region saved: England, Wales and NI assumed; 2026/27, whose lump sum allowance is £268,275.
    const tax = taxOf(ARGS);
    const untaxed =
      "Withdrawals from ISAs, general investment accounts and cash savings are not taxed here. Capital gains tax, dividend tax and tax on savings interest are not included.";
    expect(incomeTaxNotes(tax)).toEqual([
      "Income tax on pension withdrawals and the State Pension uses the 2026 to 2027 tax year's allowances and bands for every year, in today's prices. No tax region is saved, so England, Wales and Northern Ireland bands are used.",
      "25% of each pension withdrawal is tax-free until the lump sum allowance of £268,275 is reached. The rest is taxed.",
      untaxed,
    ]);
    expect(incomeTaxNotes({ ...tax, regionAssumed: false })[0]).toContain(
      "England, Wales and Northern Ireland bands are used, from your saved tax region.",
    );
    expect(incomeTaxNotes({ ...tax, region: "SCOTLAND", regionAssumed: false })[0]).toContain(
      "Scottish income tax bands are used, from your saved tax region.",
    );
    expect(incomeTaxNotes({ ...tax, withdrawalMethod: "lumpSum" })[1]).toBe(
      "This illustration takes a tax-free lump sum at retirement: 25% of your pensions, up to the lump sum allowance of £268,275. The rest is taken evenly and taxed.",
    );
    expect(incomeTaxNotes(taxOf(REFUSED))).toEqual([
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year. The figures here are before income tax.",
      untaxed,
    ]);
  });
});

describe("pot each year", () => {
  it("growth is the pot less what was paid in, never below £0", () => {
    const rows = potChartRows(
      [
        { age: 58, yearIndex: 0, paidInGbp: 100, potGbp: { lower: 90, middle: 100, higher: 130 } },
        { age: 59, yearIndex: 1, paidInGbp: 100, potGbp: { lower: 90, middle: 105, higher: 130 } },
      ],
      "lower",
    );
    // Lower case: 90 - 100 = -10, shown as £0.
    expect(rows.map((r) => [r.age, r.yearIndex, r.pot, r.paidIn, r.growth])).toEqual([
      [58, 0, 90, 100, 0],
      [59, 1, 90, 100, 0],
    ]);
    // Higher case: 130 - 100 = 30.
    expect(
      potChartRows(
        [{ age: 58, yearIndex: 0, paidInGbp: 100, potGbp: { lower: 0, middle: 0, higher: 130 } }],
        "higher",
      )[0]?.growth,
    ).toBe(30);
  });

  it("today's figure is exact, later years are estimates, and the summary names the end", () => {
    expect(potChartYearFigure(1234.4, 0, pounds)).toBe("£1,234");
    // 1,234.4 to three significant figures is 1,230.
    expect(potChartYearFigure(1234.4, 1, pounds)).toBe("~£1,230");
    expect(
      potChartSummary(
        [{ age: 60, yearIndex: 2, pot: 121_234, paidIn: 100_000, growth: 21_234 }],
        pounds,
      ),
    ).toBe("Reaches ~£121,000 at retirement, in today's prices.");
    expect(potChartSummary([], pounds)).toBe(
      "Your estimated pots each year to retirement, in today's prices.",
    );
  });
});

describe("the rule drawers", () => {
  it("dates read in words, in the UK, whatever the clock's zone", () => {
    expect(formatRuleDate("2027-04-06")).toBe("6 April 2027");
    expect(formatRuleDate("2031-04-05")).toBe("5 April 2031");
  });

  it("every unused pension savings line comes from the rules", () => {
    const lines = unusedPensionSavingsLines(UK_PENSION_INHERITANCE_RULES);
    expect(lines.notYetLaw).toBe(
      "These rules are proposed and not yet law. They may change before 6 April 2027.",
    );
    expect(lines.inheritanceTax[5]).toBe(
      "Inheritance tax is due by the end of the sixth month after the death.",
    );
    expect(lines.thresholds).toEqual([
      "Inheritance tax is usually charged at 40% on the part of an estate above its tax-free thresholds.",
      "The standard threshold is £325,000. A further £175,000 can apply when a home passes to children or grandchildren.",
      "The further threshold reduces by £1 for every £2 of estate above £2 million.",
      "Unused thresholds can pass to a surviving spouse or civil partner. These figures are fixed until 5 April 2031.",
    ]);
    expect(lines.incomeTax[0]).toContain("£1,073,100 for most people.");
    expect(lines.checked).toBe("Rules checked on 25 November 2026.");
    const other = unusedPensionSavingsLines({
      ...UK_PENSION_INHERITANCE_RULES,
      rate: 0.355,
      paymentDueMonthAfterDeath: 13,
      residenceTaperThresholdGbp: 2_500_000,
    });
    // 35.5% rounds to 36%; past the twelfth, "13th"; not whole millions, so in pounds.
    expect(other.thresholds[0]).toContain("charged at 36% on");
    expect(other.inheritanceTax[5]).toContain("end of the 13th month");
    expect(other.thresholds[2]).toContain("of estate above £2,500,000.");
  });

  it("the drawer's status line: proposed, then not before the date, then none", () => {
    const enacted = { ...UK_PENSION_INHERITANCE_RULES, status: "enacted" as const };
    expect(unusedPensionSavingsNotice({ ...enacted, status: "draft" }, "2028-01-01")).toBe(
      "notYetLaw",
    );
    expect(unusedPensionSavingsNotice(enacted, "2027-04-05")).toBe("notBefore");
    expect(unusedPensionSavingsNotice(enacted, "2027-04-06")).toBeNull();
  });

  it("every self-employed line comes from the rules, with the £80 example grossed up", () => {
    const lines = selfEmployedPensionLines(UK_SELF_EMPLOYED_PENSION_RULES);
    expect(lines.intro).toBe(
      "Shown because your employment type is self-employed. UK rules for the 2026 to 2027 tax year.",
    );
    // Basic rate 20%: £80 paid is 80 / 0.8 = £100 in the pension.
    expect(lines.facts[1]).toBe(
      "In most personal pensions, the provider adds basic rate tax relief. A payment of £80 becomes £100 in the pension.",
    );
    expect(lines.facts[3]).toContain("it covers up to £3,600 a year");
    expect(lines.facts[4]).toContain("annual allowance, £60,000 for most people");
    expect(lines.facts[6]).toContain("With profits of £7,105 or more");
    expect(lines.facts[7]).toBe(
      "Below that, voluntary Class 2 contributions cost £3.65 a week. Any new State Pension takes at least 10 qualifying years.",
    );
  });
});

describe("your plan details", () => {
  it("parses typed text: empty is none, anything else that does not fit is NaN", () => {
    expect(parseRetirementWhole(" 62 ")).toBe(62);
    expect(parseRetirementWhole("")).toBeNull();
    expect(parseRetirementWhole("61.5")).toBeNaN();
    expect(parseRetirementAmount("£31,500")).toBe(31_500);
    expect(parseRetirementAmount("0")).toBe(0);
    expect(parseRetirementAmount(" ")).toBeNull();
    expect(parseRetirementAmount("-5")).toBeNaN();
    expect(parseRetirementAmount("abc")).toBeNaN();
    expect(parseRetirementRate(" 4.5 ")).toBe(4.5);
    expect(parseRetirementRate("")).toBeNull();
  });

  it("seeds the form from the saved plan: rates times 100, a line with no status continues", () => {
    const seed = retirementPlanFormSeed({
      ...PLAN,
      growthRates: { lower: 0.02, middle: 0.045, higher: 0.07 },
      inflationRate: 0.025,
      statePensionQualifyingYears: 30,
      excludedAccountIds: ["isa"],
      target: {
        kind: "budget",
        lineSettings: [
          { budgetEntryId: "a", status: "stops" },
          { budgetEntryId: "b" },
          { budgetEntryId: "c", status: { kind: "changes", monthlyAmount: 50 } },
        ],
      },
    });
    // 0.045 x 100 = 4.5; 0.025 x 100 = 2.5.
    expect(seed).toEqual({
      retirementAge: "60",
      planToAge: "80",
      statePensionAge: "67",
      qualifyingYears: "30",
      forecast: "11000",
      targetMode: "budget",
      typedTarget: "",
      lineStatuses: { a: "stops", b: "continues", c: { kind: "changes", monthlyAmount: 50 } },
      lower: "2",
      middle: "4.5",
      higher: "7",
      inflation: "2.5",
      excludedAccountIds: ["isa"],
      spendingSteps: [],
      finalSalaryPensions: [],
    });
    expect(retirementPlanFormSeed(PLAN)).toMatchObject({
      targetMode: "typed",
      typedTarget: "20000",
    });
    // No plan: empty fields, the default band (2%, 5%, 8%) and 2% inflation.
    expect(retirementPlanFormSeed(null)).toEqual({
      retirementAge: "",
      planToAge: "",
      statePensionAge: "",
      qualifyingYears: "",
      forecast: "",
      targetMode: "typed",
      typedTarget: "",
      lineStatuses: {},
      lower: "2",
      middle: "5",
      higher: "8",
      inflation: "2",
      excludedAccountIds: [],
      spendingSteps: [],
      finalSalaryPensions: [],
    });
  });

  it("sends rates divided by 100 and no keys beyond the form's", () => {
    const result = retirementPlanSaveBody(FORM, []);
    // 4.5 / 100 = 0.045; 2.75 / 100 = 0.0275; an empty typed target is none.
    expect(result).toEqual({
      ok: true,
      body: {
        retirementAge: 62,
        planToAge: 90,
        statePensionAge: 67,
        statePensionAnnualForecastGbp: 11_500,
        statePensionQualifyingYears: null,
        growthRates: { lower: 0.02, middle: 0.045, higher: 0.07 },
        inflationRate: 0.0275,
        excludedAccountIds: ["isa"],
        target: null,
      },
    });
    const body = result.ok ? result.body : null;
    expect(Object.keys(body ?? {})).not.toContain("housingOverride");
    expect(Object.keys(body ?? {})).not.toContain("cashSavingsNominalRate");
    expect(Object.keys(body ?? {})).not.toContain("realRentGrowthRate");
  });

  it("the target: a typed figure, or every listed line with its setting", () => {
    const typed = retirementPlanSaveBody({ ...FORM, typedTarget: "£31,500" }, []);
    expect(typed.ok && typed.body.target).toEqual({ kind: "typed", yearlyAmount: 31_500 });
    const budget = retirementPlanSaveBody(
      {
        ...FORM,
        targetMode: "budget",
        typedTarget: "5",
        lineStatuses: { b: "stops", c: { kind: "changes", monthlyAmount: 50 }, gone: "stops" },
      },
      [{ id: "a" }, { id: "b" }, { id: "c" }],
    );
    // A saved "changes" goes back unchanged; a setting for a line no longer listed is dropped.
    expect(budget.ok && budget.body.target).toEqual({
      kind: "budget",
      lineSettings: [
        { budgetEntryId: "a", status: "continues" },
        { budgetEntryId: "b", status: "stops" },
        { budgetEntryId: "c", status: { kind: "changes", monthlyAmount: 50 } },
      ],
    });
  });

  it("the four checks, in order, each on its edge", () => {
    const error = checkError;
    const WHOLE = "Ages and qualifying years need to be whole numbers.";
    const AMOUNTS = "Amounts need to be numbers in pounds.";
    const AGES = "The age your money should last until needs to be later than the retirement age.";
    const RATES = "Growth rates go from 0% to 100% and inflation from -20% to 50%.";
    expect(error({ retirementAge: "61.5" })).toBe(WHOLE);
    expect(error({ planToAge: "x" })).toBe(WHOLE);
    expect(error({ statePensionAge: "66.5" })).toBe(WHOLE);
    expect(error({ qualifyingYears: "35.5" })).toBe(WHOLE);
    expect(error({ retirementAge: "61.5", forecast: "abc" })).toBe(WHOLE);
    expect(error({ forecast: "abc" })).toBe(AMOUNTS);
    expect(error({ typedTarget: "-5" })).toBe(AMOUNTS);
    expect(error({ forecast: "abc", planToAge: "50" })).toBe(AMOUNTS);
    expect(error({ planToAge: "62" })).toBe(AGES);
    expect(error({ planToAge: "61" })).toBe(AGES);
    expect(error({ planToAge: "63" })).toBeNull();
    expect(error({ retirementAge: "", planToAge: "50" })).toBeNull();
    expect(error({ planToAge: "", retirementAge: "99" })).toBeNull();
    expect(error({ planToAge: "50", lower: "101" })).toBe(AGES);
    expect(error({ lower: "100", higher: "0" })).toBeNull();
    expect(error({ lower: "100.01" })).toBe(RATES);
    expect(error({ middle: "-0.01" })).toBe(RATES);
    expect(error({ higher: "abc" })).toBe(RATES);
    expect(error({ inflation: "-20" })).toBeNull();
    expect(error({ inflation: "50" })).toBeNull();
    expect(error({ inflation: "-20.5" })).toBe(RATES);
    expect(error({ inflation: "50.5" })).toBe(RATES);
    expect(error({ inflation: "abc" })).toBe(RATES);
  });

  it("the form's message: a check, then the server's error, then the saved line while unchanged", () => {
    const base = { formError: null, saveError: null, saveSuccess: null, dirtyAfterSave: false };
    expect(retirementFormMessage(base)).toEqual({ alert: null, status: null });
    expect(retirementFormMessage({ ...base, saveSuccess: "Saved." })).toEqual({
      alert: null,
      status: "Saved.",
    });
    expect(retirementFormMessage({ ...base, saveSuccess: "Saved.", dirtyAfterSave: true })).toEqual(
      { alert: null, status: null },
    );
    expect(retirementFormMessage({ ...base, saveSuccess: "Saved.", saveError: "Failed." })).toEqual(
      { alert: "Failed.", status: null },
    );
    expect(retirementFormMessage({ ...base, saveSuccess: "Saved.", formError: "Check." })).toEqual({
      alert: "Check.",
      status: null,
    });
    expect(retirementFormMessage({ ...base, formError: "Check.", saveError: "Failed." })).toEqual({
      alert: "Check.",
      status: null,
    });
  });

  it("which save message the page passes down, only once the save is answered", () => {
    expect(retirementSaveMessages(true, { ok: true })).toEqual({
      saveError: null,
      saveSuccess: "Retirement plan saved.",
    });
    expect(retirementSaveMessages(false, { ok: true })).toEqual({
      saveError: null,
      saveSuccess: null,
    });
    expect(retirementSaveMessages(true, { success: false, error: "Failed." })).toEqual({
      saveError: "Failed.",
      saveSuccess: null,
    });
    expect(retirementSaveMessages(false, { success: false, error: "Failed." })).toEqual({
      saveError: null,
      saveSuccess: null,
    });
    expect(retirementSaveMessages(true, { success: true, error: "Failed." })).toEqual({
      saveError: null,
      saveSuccess: null,
    });
    expect(retirementSaveMessages(true, { ok: false })).toEqual({
      saveError: null,
      saveSuccess: null,
    });
    expect(retirementSaveMessages(true, undefined)).toEqual({ saveError: null, saveSuccess: null });
  });
});

/** The inheritance tax deadline sentence when the tax is due in month `n` after the death. */
const dueMonthLine = (n: number) =>
  unusedPensionSavingsLines({ ...UK_PENSION_INHERITANCE_RULES, paymentDueMonthAfterDeath: n })
    .inheritanceTax[5];

/**
 * The edges each rule turns on, found by the mutation run (docs/testing/mutation-triage.md): a
 * test here fails when the comparison, fallback or sentence it names is changed.
 */
describe("the edges each rule turns on", () => {
  it("salary sacrifice and the employer's National Insurance carry through from the profile", () => {
    const profile = {
      employmentType: "employed",
      annualSalary: 40_000,
      pensionPercent: 5,
      pensionEmployerPercent: 3,
      isSalarySacrifice: true,
      isSalarySacrificeEmployerNi: true,
    };
    const args = retirementArgsFromSaved(
      { userProfile: profile, accounts: [], budgetEntries: [], retirementPlan: PLAN },
      NOW,
    );
    expect(args.workplacePension).toMatchObject({ isSalarySacrifice: true, passEmployerNi: true });
    // Only the employer's rate saved, and no salary: still the salary-not-set case.
    expect(
      retirementWorkplaceSalaryNotSet({
        employmentType: "employed",
        annualSalary: null,
        pensionEmployerPercent: 3,
      }),
    ).toBe(true);
  });

  it("income tax refused and no State Pension: the strip asks for the details", () => {
    const page = pageOf({
      ...REFUSED,
      plan: { ...PLAN, statePensionAge: null, statePensionAnnualForecastGbp: null },
    });
    expect(page.strip?.[0]?.subtext).toBe("Your State Pension age is missing.");
  });

  it("the difference is after income tax when it is worked out, and before tax when refused", () => {
    // £1,000,000 over 20 years at 0% real growth is £50,000 a year. A quarter of each payment is
    // tax-free, so £37,500 is taxed: (37,500 - 12,570) x 20% = £4,986, leaving £45,014.
    // The difference after tax is 45,014 - 20,000 = £25,014, ~£25,000 (before tax it is £30,000).
    const big = {
      ...ARGS,
      accounts: [{ id: "pen", name: "Workplace pension", type: "Pension", balance: 1_000_000 }],
    };
    expect(scenarioOf(big, {}, { isModified: false }).note).toBe(
      "Your target: £20,000 a year. Difference: ~£25,000 a year. Estimated income tax: ~£4,990 a year.",
    );
    // Refused: £5,000 before tax against £20,000 is -£15,000, and no income tax sentence.
    const refused = scenarioOf(REFUSED, {}, { isModified: false });
    expect(refused.note).toBe("Your target: £20,000 a year. Difference: −~£15,000 a year.");
    // From 67 before tax: 5,000 + 11,000 = £16,000.
    expect(refused.row).toEqual({
      label: "From State Pension age (67)",
      value: "~£16,000 a year",
    });
  });

  it("paying in exactly the annual allowance is not more than it", () => {
    const exact = {
      ...ARGS,
      birthYear: 1981,
      workplacePension: { annualSalary: 150_000, employeePercent: 37, employerPercent: 3 },
    };
    // 37% + 3% of £150,000 is £60,000: the allowance itself, not above it.
    expect(scenarioOf(exact).note).not.toContain("annual allowance");
    expect(scenarioOf(exact, { employeePercent: 38 }).note).toContain(
      " In this illustration £61,500 a year is paid into pensions.",
    );
  });

  it("no saved plan: the result label still names the age from the what-if", () => {
    const s = scenarioOf({ ...ARGS, birthYear: null }, { retirementAge: 63 });
    expect(s.resultLabel).toBe("Estimated yearly income from age 63");
  });

  it("the workplace line without salary sacrifice is the note alone", () => {
    const set = { annualSalary: 45_000, employeePercent: 5, employerPercent: 3 };
    expect(scenarioOf({ ...ARGS, workplacePension: set }).drawer?.workplaceLine).toBe(
      workplaceNote(set),
    );
    expect(WORKPLACE_SALARY_NOT_SET_TEXT).toBe(
      "Workplace pension: your salary is not set, so your contributions are not included.",
    );
  });

  it("every unused pension savings sentence, and each month's ordinal", () => {
    const lines = unusedPensionSavingsLines(UK_PENSION_INHERITANCE_RULES);
    expect(lines.intro).toBe(
      "UK rules for pension savings left when someone dies. This is general information, the same for everyone, and does not use your figures.",
    );
    expect(lines.notBefore).toBe(
      "These rules apply to deaths on or after 6 April 2027. They do not apply before that date.",
    );
    expect(lines.inheritanceTax).toEqual([
      "From 6 April 2027, most unused pension savings and pension death benefits count as part of a person's estate for inheritance tax.",
      "An estate is everything a person owns when they die.",
      "Anything left to a spouse or civil partner, or to charity, is free of inheritance tax.",
      "Death in service benefits and scheme pensions paid to dependants are not counted.",
      "The people dealing with the estate report the pension and pay any tax. They can usually ask the pension scheme to pay its share.",
      "Inheritance tax is due by the end of the sixth month after the death.",
    ]);
    expect(lines.incomeTax).toEqual([
      "After a death before age 75, the pension is usually free of income tax. Lump sums are tax-free up to the lump sum and death benefit allowance, £1,073,100 for most people.",
      "After a death at 75 or over, the pension is taxed as income of the person who receives it.",
      "Inheritance tax paid on the pension is taken off the amount taxed as income.",
    ]);
    expect(lines.noEstimate).toBe(
      "Flump does not estimate inheritance tax. It does not hold details of a will, gifts or other belongings.",
    );
    const words = [
      "first",
      "second",
      "third",
      "fourth",
      "fifth",
      "sixth",
      "seventh",
      "eighth",
      "ninth",
      "tenth",
      "eleventh",
      "twelfth",
    ];
    expect(words.map((_, i) => dueMonthLine(i + 1))).toEqual(
      words.map((w) => `Inheritance tax is due by the end of the ${w} month after the death.`),
    );
  });

  it("every self-employed fact, word for word", () => {
    expect(selfEmployedPensionLines(UK_SELF_EMPLOYED_PENSION_RULES).facts).toEqual([
      "There is no employer paying in and no automatic enrolment. A self-employed person can set up their own pension.",
      "In most personal pensions, the provider adds basic rate tax relief. A payment of £80 becomes £100 in the pension.",
      "Higher and additional rate relief is claimed through Self Assessment. Scottish income tax rates give different amounts.",
      "Tax relief covers contributions up to a year's UK earnings. Where earnings are lower, it covers up to £3,600 a year, including the relief.",
      "Contributions above the annual allowance, £60,000 for most people, can lead to a tax charge.",
      "Pension contributions do not reduce Class 4 National Insurance.",
      "With profits of £7,105 or more, Class 2 National Insurance is treated as paid. That adds a qualifying year for the State Pension.",
      "Below that, voluntary Class 2 contributions cost £3.65 a week. Any new State Pension takes at least 10 qualifying years.",
    ]);
  });

  it("only spaces typed is nothing typed", () => {
    expect(parseRetirementWhole("   ")).toBeNull();
    expect(parseRetirementRate("   ")).toBeNull();
  });

  it("the form seed: a missing figure is empty, and no target is a typed one left empty", () => {
    expect(retirementPlanFormSeed(PLAN).qualifyingYears).toBe("");
    expect(retirementPlanFormSeed({ ...PLAN, target: null })).toMatchObject({
      targetMode: "typed",
      typedTarget: "",
      lineStatuses: {},
    });
  });

  it("a failed check is never ok, and the age check needs both ages", () => {
    for (const change of [
      { retirementAge: "61.5" },
      { forecast: "abc" },
      { planToAge: "62" },
      { lower: "101" },
    ]) {
      expect(retirementPlanSaveBody({ ...FORM, ...change }, []).ok).toBe(false);
    }
    // No retirement age: a plan-to age of 0 is not compared with anything.
    expect(checkError({ retirementAge: "", planToAge: "0" })).toBeNull();
  });

  it("an empty check message is no alert, and only an object answer is read", () => {
    expect(
      retirementFormMessage({
        formError: "",
        saveError: null,
        saveSuccess: null,
        dirtyAfterSave: false,
      }).alert,
    ).toBeNull();
    expect(retirementSaveMessages(true, "ok")).toEqual({ saveError: null, saveSuccess: null });
    expect(retirementSaveMessages(true, { success: false, error: 5 })).toEqual({
      saveError: null,
      saveSuccess: null,
    });
  });

  it("exports the canonical wording and Until age formatter for the last-until field", () => {
    expect(PLAN_TO_AGE_LABEL).toBe("How long should your money last?");
    expect(UNTIL_AGE_PREFIX).toBe("Until age");
    expect(untilAgeText(95)).toBe("Until age 95");
    expect(untilAgeText(80)).toBe("Until age 80");
  });
});
