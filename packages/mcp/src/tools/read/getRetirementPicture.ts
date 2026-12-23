import { AI_DATA_SETS } from "@flump/api-contract";
import type { AiDataSet } from "@flump/api-contract";
import {
  buildRetirementPlanInput,
  calculateRetirementPlan,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  doesAccountCountTowardsRetirement,
  MCP_NOTICE,
  retirementArgsFromContextInput,
  selectClosedRetirementPots,
  selectRetirementCountedSeries,
  toSnapshotRows,
  countedFinalSalaryPensions,
  UK_LIFETIME_ISA_RULES,
  UK_PENSION_ACCESS_RULES,
} from "@flump/finance-engine";
import type {
  RetirementGrowthBand,
  RetirementInputMissingField,
  RetirementStatePensionMissingField,
} from "@flump/finance-engine";
import { formatRuleDate, retirementWholePounds } from "@flump/finance-engine/retirement";
import { z } from "zod";
import { dataSetOn, notSharedMissing } from "../../data-access.js";
import { defineFlumpTool } from "../../define-tool.js";
import type { ToolOutput } from "../../envelope.js";
import {
  ASK_NO_ACCOUNTS,
  askSalaryForPension,
  capMissing,
  loadReadModel,
  round2,
} from "./common.js";
import type { Missing } from "./common.js";

type Assumption = NonNullable<ToolOutput<unknown>["assumptions"]>[number];

const bandSchema = z.object({
  lower: z.number(),
  middle: z.number(),
  higher: z.number(),
});

/** The figures the retirement tool returns. Every estimate is null while details are missing. */
const retirementFiguresSchema = {
  currentAge: z.number().nullable(),
  retirementAge: z.number().nullable(),
  planToAge: z.number().nullable(),
  /** Null, with every estimate built on it, while the user has not shared their accounts. */
  currentCountedPotGbp: z.number().nullable(),
  /** Estimated yearly income before tax from the retirement age (the first year of retirement). */
  estimatedYearlyIncomeGbp: bandSchema.nullable(),
  /** The same first year after income tax: the headline figure the web page shows. */
  estimatedYearlyIncomeAfterTaxGbp: bandSchema.nullable(),
  /** Estimated income tax in the first year of retirement. */
  estimatedIncomeTaxYearlyGbp: bandSchema.nullable(),
  /** Pots only, the first year of retirement before State Pension age; null when there is no gap. */
  incomeBeforeStatePensionAgeGbp: bandSchema.nullable(),
  /** Pots plus the State Pension, from State Pension age; null while the State Pension is left out. */
  incomeFromStatePensionAgeGbp: bandSchema.nullable(),
  /** The two figures above after income tax. */
  incomeBeforeStatePensionAgeAfterTaxGbp: bandSchema.nullable(),
  incomeFromStatePensionAgeAfterTaxGbp: bandSchema.nullable(),
  /** The minimum age the estimate counts pensions from (55 or 57, from the birth year). */
  pensionAccessAge: z.number().nullable(),
  /**
   * Income from that age, when it is after the retirement age and inside the plan: until then the
   * figures from the retirement age hold no pension money. Null when there is no such gap.
   */
  incomeFromPensionAccessAgeGbp: bandSchema.nullable(),
  incomeFromPensionAccessAgeAfterTaxGbp: bandSchema.nullable(),
  /**
   * The counted Lifetime ISAs: money from them joins at `startAge` (60, or the retirement age when
   * later) and `yearlyIncomeGbp` is their own part of the income from then. Null without one.
   */
  lifetimeIsa: z
    .object({
      startAge: z.number(),
      insidePlan: z.boolean(),
      yearlyIncomeGbp: z.number(),
      countedYearlyPaymentGbp: z.number(),
      paymentLimitApplied: z.boolean(),
      bonusCounted: z.boolean(),
    })
    .nullable(),
  /**
   * Final salary and career average pensions: each pays from `countedFromAge` (its own age, or the
   * retirement age when later), and `firstYearGbp` is its amount then, before tax. It is already in
   * every income figure from that age. Empty without one.
   */
  finalSalaryPensions: z.array(
    z.object({
      fromAge: z.number(),
      yearlyAmountGbp: z.number(),
      risesWithPrices: z.boolean(),
      insidePlan: z.boolean(),
      countedFromAge: z.number(),
      firstYearGbp: z.number(),
    }),
  ),
  /** With a tax-free lump sum at retirement (not saved today, so null): the lump sum, outside yearly income. */
  taxFreeLumpSumGbp: bandSchema.nullable(),
  projectedPotAtRetirementGbp: bandSchema.nullable(),
  targetYearlyIncomeGbp: z.number().nullable(),
  /** Income before tax less the user's target. */
  differenceYearlyGbp: bandSchema.nullable(),
  differenceBeforeStatePensionAgeGbp: bandSchema.nullable(),
  differenceFromStatePensionAgeGbp: bandSchema.nullable(),
  /** Income after income tax less the user's target (the difference the web page shows). */
  differenceYearlyAfterTaxGbp: bandSchema.nullable(),
  differenceBeforeStatePensionAgeAfterTaxGbp: bandSchema.nullable(),
  differenceFromStatePensionAgeAfterTaxGbp: bandSchema.nullable(),
  differenceFromPensionAccessAgeAfterTaxGbp: bandSchema.nullable(),
  /** Why income tax is not estimated (Scottish rates not published for the year), or null. */
  incomeTaxNotice: z.string().nullable(),
  statePensionIncluded: z.boolean(),
  statePensionAnnualGbp: z.number().nullable(),
  statePensionAge: z.number().nullable(),
  housingKind: z.string().nullable(),
  housingAverageAnnualGbp: z.number().nullable(),
  assumptions: z.object({
    growthRates: bandSchema,
    inflationRate: z.number(),
    /** "ufpls" (25% of each pension withdrawal tax-free) or "lumpSum" (tax-free cash at retirement). */
    withdrawalMethod: z.string(),
    taxYear: z.string().nullable(),
    taxRegion: z.string().nullable(),
    taxRegionAssumed: z.boolean(),
  }),
};

const result = z.object({
  ...retirementFiguresSchema,
  monthlySeries: z.array(
    z.object({
      month: z.string(),
      totalCountedGbp: z.number(),
      hasCarriedForward: z.boolean(),
      changeFromPreviousGbp: z.number().nullable(),
    }),
  ),
  notes: z.array(z.string()),
});

const ASK = {
  birthYear: {
    field: "birthYear",
    why: "No birth year is saved on the profile, so the current age is not known.",
    askUser: "What year were you born? You can save it on your profile in Flump.",
  },
  retirementAge: {
    field: "retirementAge",
    why: "No retirement age is saved in the retirement plan.",
    askUser: "At what age do you plan to retire?",
  },
  planToAge: {
    field: "planToAge",
    why: "No plan-to age is saved in the retirement plan.",
    askUser: "Up to what age would you like to plan your retirement income?",
  },
  statePensionAge: {
    field: "statePensionAge",
    why: "No State Pension age is saved, so the State Pension is left out of the estimate.",
    askUser:
      "What is your State Pension age? You can check it at https://www.gov.uk/state-pension-age.",
  },
  statePensionAmount: {
    field: "statePensionAmount",
    why: "No State Pension forecast or qualifying years are saved, so the State Pension is left out of the estimate.",
    askUser:
      "What is your yearly State Pension forecast, or how many National Insurance qualifying years do you have?",
  },
  targetYearlyGbp: {
    field: "targetYearlyGbp",
    why: "No yearly retirement target is saved.",
    askUser: "What yearly retirement income, in today's prices, is your own target?",
  },
} satisfies Record<
  RetirementInputMissingField | RetirementStatePensionMissingField | "targetYearlyGbp",
  Missing
>;

const pct = (rate: number) => `${round2(rate * 100)}%`;
const band = (b: RetirementGrowthBand<number> | null) =>
  b === null
    ? null
    : { lower: round2(b.lower), middle: round2(b.middle), higher: round2(b.higher) };

/** What goes with the pots while the accounts are not shared, as missing[] names it. */
const POT_FIELDS = ["currentCountedPotGbp", "monthlySeries", "estimatedYearlyIncomeGbp"];

/** Runs the saved plan through the shared engine builder, so the figures match the web page. */
export async function runRetirementPlan(
  ctx: Parameters<typeof loadReadModel>[0],
  now: Date = new Date(),
) {
  const m = await loadReadModel(ctx);
  // The workplace contributions are worked out from the saved salary ("Income and profile
  // details"). While that set is not shared they are left out of the estimate (fail closed).
  const salaryShared = dataSetOn(ctx, "profile");
  const raw = salaryShared ? m.raw : { ...m.raw, workplacePension: null };
  const args = retirementArgsFromContextInput(raw, now);
  const built = buildRetirementPlanInput(args);
  const missing: Array<Missing> = [];
  const assumptions: Array<Assumption> = [];
  if (m.accounts.length === 0) {
    missing.push(ASK_NO_ACCOUNTS);
  }
  // A saved workplace rate with no salary: the contribution is left out of the estimate, and the
  // agent is told so, never a silent £0 (system audit leftovers, item 1).
  // Salary payments into a final salary pension build no pot, so nothing is missing without them.
  const salaryBuildsPot = !countedFinalSalaryPensions(args).some((p) => p.paidFromSalary);
  const salaryAsk = salaryBuildsPot ? askSalaryForPension(m.raw) : null;
  const contributionsAsk = salaryShared
    ? salaryAsk
    : (salaryBuildsPot && m.raw.workplacePension) || salaryAsk
      ? notSharedMissing("profile", "workplacePensionContributions")
      : null;
  if (contributionsAsk) {
    missing.push(contributionsAsk);
  }

  const counted = built.accounts.filter((a) => doesAccountCountTowardsRetirement(a));
  const currentCountedPotGbp = round2(counted.reduce((sum, a) => sum + a.balanceGbp, 0));

  const savedPlan = m.raw.retirementPlan ?? null;
  const growthRates = {
    lower: savedPlan?.growthRates?.lower,
    middle: savedPlan?.growthRates?.middle,
    higher: savedPlan?.growthRates?.higher,
  };

  if (!built.ok) {
    for (const field of built.missing) {
      missing.push(ASK[field]);
    }
  } else {
    for (const field of built.statePensionMissing) {
      missing.push(ASK[field]);
    }
  }

  const plan = built.ok ? calculateRetirementPlan(built.input) : null;
  // Two figures are read from outside the plan: housing (unless the plan has its own housing
  // choice), and a target built from the budget, which adds that housing and counts debt lines.
  const housing = built.ok ? built.input.housing : undefined;
  const hasMortgage = housing?.housingStatus === "mortgage";
  const mortgage = hasMortgage ? housing.mortgage : null;
  // A mortgage with its payment and term both saved is read as saved. Without one of them the
  // engine works it out from the rate, which could be worked back from the cost.
  const readsRate =
    (mortgage?.interestRateApr ?? 0) > 0 &&
    !((mortgage?.monthlyPaymentGbp ?? 0) > 0 && (mortgage?.remainingTermMonths ?? 0) > 0);
  const housingSets: ReadonlyArray<AiDataSet> =
    plan === null || plan.housing.overridden
      ? []
      : [
          "profile",
          ...(hasMortgage ? (["accounts"] as const) : []),
          ...(readsRate ? (["debt"] as const) : []),
        ];
  const targetSets: ReadonlyArray<AiDataSet> =
    plan !== null && savedPlan?.target?.kind === "budget"
      ? [
          "budget",
          ...housingSets,
          ...(m.picture.budgetRows.some((row) => row.linked === "debt" && !row.notSet)
            ? (["debt"] as const)
            : []),
        ]
      : [];
  const potsShared = dataSetOn(ctx, "accounts");
  const isOff = (set: AiDataSet) => !dataSetOn(ctx, set);
  const housingHidden = housingSets.some(isOff);
  const targetHidden = targetSets.some(isOff);
  const notShared: Array<Missing> = [];
  for (const set of AI_DATA_SETS.filter(isOff)) {
    const fields = [
      ...(set === "accounts" ? POT_FIELDS : []),
      ...(housingSets.includes(set) ? ["housingKind", "housingAverageAnnualGbp"] : []),
      ...(targetSets.includes(set) ? ["targetYearlyIncomeGbp"] : []),
    ];
    if (fields.length > 0) {
      notShared.push(notSharedMissing(set, fields.join(",")));
    }
  }
  const target = targetHidden ? null : (plan?.targetYearlyIncome ?? null);
  // The pots are account balances ("Accounts and net worth"), so every estimate that draws on
  // them goes while that set is off. The ages, target and State Pension are the plan's own.
  const potBand = (b: RetirementGrowthBand<number> | null) => (potsShared ? band(b) : null);
  // The differences are income less the target, so they go with it.
  const targetBand = (b: RetirementGrowthBand<number> | null | undefined) =>
    targetHidden ? null : potBand(b ?? null);
  if (plan?.targetYearlyIncome === null && !targetHidden) {
    missing.push(ASK.targetYearlyGbp);
  }

  const rates = plan?.assumptions.growthRates ?? {
    lower: growthRates.lower ?? DEFAULT_RETIREMENT_GROWTH_CASES.lower,
    middle: growthRates.middle ?? DEFAULT_RETIREMENT_GROWTH_CASES.middle,
    higher: growthRates.higher ?? DEFAULT_RETIREMENT_GROWTH_CASES.higher,
  };
  const inflationRate =
    plan?.assumptions.inflationRate ??
    savedPlan?.inflationRate ??
    DEFAULT_RETIREMENT_INFLATION_RATE;
  assumptions.push({
    field: "growthRates",
    value: `${pct(rates.lower)}, ${pct(rates.middle)}, ${pct(rates.higher)} a year before inflation; ${pct(inflationRate)} inflation`,
    source: savedPlan ? "user_profile" : "default",
    reason:
      "A reference band for the three cases, not a prediction. Figures are in today's prices.",
  });
  if (plan) {
    const region =
      plan.tax.region === "SCOTLAND" ? "Scotland" : "England, Wales and Northern Ireland";
    assumptions.push(
      {
        field: "incomeTax",
        value: `${plan.tax.taxYear} allowances and bands, ${region}`,
        source: plan.tax.regionAssumed ? "default" : "user_profile",
        reason: plan.tax.refusal
          ? `${plan.tax.refusal.notice} Income figures are before tax and after-tax figures are null.`
          : `Income tax on pension withdrawals and the State Pension uses the ${plan.tax.taxYear} allowances and bands for every year, in today's money.${plan.tax.regionAssumed ? " No tax region is saved, so England, Wales and Northern Ireland bands are assumed." : ""} ${plan.tax.withdrawalMethod === "lumpSum" ? "A tax-free lump sum at retirement (25% of the pension pot, at most the lump sum allowance), then the rest taxed." : "25% of each pension withdrawal is tax-free until the lump sum allowance is used, then the rest is taxed."}`,
      },
      {
        field: "untaxedWithdrawals",
        value: "ISA, general investment and cash savings withdrawals",
        source: "default",
        reason:
          "Not taxed in this estimate. Capital gains tax, dividend tax and tax on savings interest are not included.",
      },
    );
  }
  if (plan) {
    const { minimumAge, startsLater, insidePlan } = plan.pensionAccess;
    assumptions.push({
      field: "pensionAccessAge",
      value: minimumAge,
      source: "derived",
      reason: `The usual minimum age for taking a personal or workplace pension, from the birth year: ${UK_PENSION_ACCESS_RULES.ageBefore}, rising to ${UK_PENSION_ACCESS_RULES.ageFrom} on ${formatRuleDate(UK_PENSION_ACCESS_RULES.risesOn)}. Some people can take theirs earlier.${startsLater ? (insidePlan ? ` Income from the retirement age holds no money from pension accounts until age ${minimumAge}.` : ` The plan ends before age ${minimumAge}, so it includes no income from pension accounts.`) : ""}`,
    });
  }
  const lifetimeIsa = potsShared ? (plan?.lifetimeIsa ?? null) : null;
  if (lifetimeIsa) {
    const { paymentsEndAge, freeAccessAge, yearlyPaymentLimitGbp } = UK_LIFETIME_ISA_RULES;
    assumptions.push({
      field: "lifetimeIsa",
      value: lifetimeIsa.startAge,
      source: "derived",
      reason: `Payments into a Lifetime ISA are counted until the year the person turns ${paymentsEndAge}, or retires if sooner, at most ${retirementWholePounds(yearlyPaymentLimitGbp)} a year${lifetimeIsa.bonusCounted ? " before the bonus, with the 25% government bonus added" : ", without the government bonus"}. It is drawn from age ${freeAccessAge}, or the retirement age if later.${lifetimeIsa.insidePlan ? (lifetimeIsa.startsLater ? ` Income before age ${freeAccessAge} holds no money from it.` : "") : " The plan ends by then, so it includes no income from it."} No earlier withdrawal or charge is modelled. This is an estimate, not advice.`,
    });
  }
  const finalSalaryPensions = plan?.finalSalaryPensions ?? [];
  if (plan && finalSalaryPensions.length > 0) {
    const level = finalSalaryPensions.some((p) => p.insidePlan && !p.risesWithPrices);
    assumptions.push({
      field: "finalSalaryPensions",
      value: finalSalaryPensions
        .map((p) => `${retirementWholePounds(p.yearlyAmount)} a year from age ${p.fromAge}`)
        .join(", "),
      source: "user_profile",
      reason: `Final salary or career average pensions, as the user typed them, before tax and in today's money. Each is counted from its own age, or the retirement age if later. All of it is taxable income. A lump sum from the scheme is not counted.${finalSalaryPensions.some((p) => !p.insidePlan) ? ` One paid from age ${plan.planToAge} or later is not counted, because the plan ends then.` : ""}${level ? " One stays the same amount each year, so income is lower in later years. A figure that names no age is for the year at the retirement age." : ""}${salaryBuildsPot ? "" : " The user's salary payments go into one of them, so they build no pot."} The minimum pension age above is for pension accounts. This is an estimate, not advice.`,
    });
  }
  const spendingSteps = (savedPlan?.spendingSteps ?? []).filter(
    (step) => step.fromAge < (plan?.planToAge ?? 0),
  );
  if (plan?.targetYearlyIncome && spendingSteps.length > 0) {
    assumptions.push({
      field: "spendingByAge",
      value: spendingSteps
        .map(
          (step) => `${retirementWholePounds(step.yearlyAmount)} a year from age ${step.fromAge}`,
        )
        .join(", "),
      source: "user_profile",
      reason: plan.incomeFollowsSpending
        ? `The user's spending changes at these ages, and savings and pension accounts are taken in line with it. Income, tax and target figures differ by year. A figure that names an age is for the year at that age. A figure that names no age is for the year at the retirement age. The State Pension does not change with spending.${finalSalaryPensions.some((p) => p.insidePlan) ? " Neither do final salary or career average pensions." : ""}`
        : "The latest of these amounts that has started by the retirement age is the target, in place of the one the plan was saved with.",
    });
  }
  if (built.ok && built.retirementAgeAdjusted) {
    assumptions.push({
      field: "retirementAge",
      value: built.input.retirementAge,
      source: "derived",
      reason: "The saved retirement age is below the current age, so the current age is used.",
    });
  }

  const figures = {
    currentAge: built.currentAge,
    retirementAge: plan?.retirementAge ?? null,
    planToAge: plan?.planToAge ?? null,
    currentCountedPotGbp: potsShared ? currentCountedPotGbp : null,
    estimatedYearlyIncomeGbp: potBand(plan?.estimatedYearlyIncomeGbp ?? null),
    incomeBeforeStatePensionAgeGbp: potBand(
      plan?.estimatedYearlyIncomeBeforeStatePensionAgeGbp ?? null,
    ),
    incomeFromStatePensionAgeGbp: potBand(
      plan?.estimatedYearlyIncomeFromStatePensionAgeGbp ?? null,
    ),
    estimatedYearlyIncomeAfterTaxGbp: potBand(plan?.estimatedYearlyIncomeAfterTaxGbp ?? null),
    estimatedIncomeTaxYearlyGbp: potBand(plan?.estimatedIncomeTaxYearlyGbp ?? null),
    incomeBeforeStatePensionAgeAfterTaxGbp: potBand(
      plan?.estimatedYearlyIncomeBeforeStatePensionAgeAfterTaxGbp ?? null,
    ),
    incomeFromStatePensionAgeAfterTaxGbp: potBand(
      plan?.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp ?? null,
    ),
    pensionAccessAge: plan?.pensionAccess.minimumAge ?? null,
    incomeFromPensionAccessAgeGbp: potBand(
      plan?.estimatedYearlyIncomeFromPensionAccessAgeGbp ?? null,
    ),
    incomeFromPensionAccessAgeAfterTaxGbp: potBand(
      plan?.estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp ?? null,
    ),
    lifetimeIsa: lifetimeIsa && {
      startAge: lifetimeIsa.startAge,
      insidePlan: lifetimeIsa.insidePlan,
      yearlyIncomeGbp: lifetimeIsa.yearlyIncomeGbp,
      countedYearlyPaymentGbp: lifetimeIsa.countedYearlyGbp,
      paymentLimitApplied: lifetimeIsa.paymentLimitApplied,
      bonusCounted: lifetimeIsa.bonusCounted,
    },
    finalSalaryPensions: finalSalaryPensions.map((p) => ({
      fromAge: p.fromAge,
      yearlyAmountGbp: p.yearlyAmount,
      risesWithPrices: p.risesWithPrices,
      insidePlan: p.insidePlan,
      countedFromAge: p.countedFromAge,
      firstYearGbp: p.firstYearGbp,
    })),
    taxFreeLumpSumGbp: potBand(plan?.tax.taxFreeLumpSumGbp ?? null),
    projectedPotAtRetirementGbp: potBand(plan?.projectedPotAtRetirementGbp ?? null),
    targetYearlyIncomeGbp: target === null ? null : round2(target),
    differenceYearlyGbp: targetBand(plan?.differenceYearly),
    differenceBeforeStatePensionAgeGbp: targetBand(plan?.differenceBeforeStatePensionAgeYearly),
    differenceFromStatePensionAgeGbp: targetBand(plan?.differenceFromStatePensionAgeYearly),
    differenceYearlyAfterTaxGbp: targetBand(plan?.differenceYearlyAfterTax),
    differenceBeforeStatePensionAgeAfterTaxGbp: targetBand(
      plan?.differenceBeforeStatePensionAgeYearlyAfterTax,
    ),
    differenceFromStatePensionAgeAfterTaxGbp: targetBand(
      plan?.differenceFromStatePensionAgeYearlyAfterTax,
    ),
    differenceFromPensionAccessAgeAfterTaxGbp: targetBand(
      plan?.differenceFromPensionAccessAgeYearlyAfterTax,
    ),
    incomeTaxNotice: plan?.tax.refusal?.notice ?? null,
    statePensionIncluded: plan?.statePension != null,
    statePensionAnnualGbp: plan?.statePension ? round2(plan.statePension.annualAmountGbp) : null,
    statePensionAge: plan?.statePension?.statePensionAge ?? null,
    housingKind: housingHidden ? null : (plan?.housing.kind ?? null),
    housingAverageAnnualGbp:
      plan && !housingHidden ? round2(plan.housing.averageAnnualCostGbp) : null,
    assumptions: {
      growthRates: rates,
      inflationRate,
      withdrawalMethod: plan?.tax.withdrawalMethod ?? "ufpls",
      taxYear: plan?.tax.taxYear ?? null,
      taxRegion: plan?.tax.region ?? null,
      taxRegionAssumed: plan?.tax.regionAssumed ?? true,
    },
  };

  return {
    m,
    counted,
    figures,
    // The sets not shared are always named, whatever else is folded together.
    missing: [
      ...capMissing(missing, {
        field: "retirementDetails",
        why: "Several retirement plan details are not saved.",
        askUser: "Which retirement plan details would you like to add?",
      }),
      ...notShared,
    ],
    assumptions,
  };
}

export const getRetirementPicture = defineFlumpTool({
  name: "get_retirement_picture",
  title: "Retirement plan estimate",
  description:
    "Reads the user's saved retirement plan and estimates yearly retirement income in today's prices, before and after income tax, from counted accounts, saved housing details and the State Pension details the user gave, beside the user's own target. Returns income from the retirement age and, separately, from the minimum pension age when that is later, and from State Pension age. Never proposes a target or fills in an age: while the birth year, retirement age or plan-to age is missing, figures are null and missing lists what to ask. Includes the monthly counted-pots history. While the user has not shared Accounts and net worth, the pots, their history and every income estimate are left out.",
  input: {},
  result,
  maxTokens: 2000,
  async handler(_input, ctx) {
    const run = await runRetirementPlan(ctx);

    const snapshotRows = toSnapshotRows(run.m.raw.accountDetails ?? []);
    const series = dataSetOn(ctx, "accounts")
      ? selectRetirementCountedSeries(
          [
            ...run.counted,
            ...selectClosedRetirementPots(
              run.m.raw.closedAccounts ?? [],
              run.m.raw.retirementPlan?.excludedAccountIds,
            ),
          ],
          snapshotRows,
        )
      : [];
    const monthlySeries = series.slice(-12).map((pt) => ({
      month: pt.month,
      totalCountedGbp: round2(pt.totalCountedGbp),
      hasCarriedForward: pt.hasCarriedForward,
      changeFromPreviousGbp:
        pt.changeFromPreviousGbp === null ? null : round2(pt.changeFromPreviousGbp),
    }));

    return {
      result: {
        ...run.figures,
        monthlySeries,
        notes: [
          MCP_NOTICE,
          "Figures are estimates in today's prices, given before and after income tax. Differences from the user's own target are given both ways.",
          ...(run.figures.incomeTaxNotice ? [run.figures.incomeTaxNotice] : []),
        ],
      },
      missing: run.missing,
      assumptions: run.assumptions,
      notice: MCP_NOTICE,
    };
  },
});

/** The `result` schema inside this tool's output envelope, exported for typed test reads. */
export { result as getRetirementPictureResult };
