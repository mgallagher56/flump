import { computeRetirementPlan, retirementArgsFromRows } from "../retirement-page.js";
import type { RetirementPageRows } from "../retirement-page.js";
import type { RetirementGrowthBand, RetirementPlanResult } from "../retirement.js";
import type { HomeChartRows } from "./data.js";
import { emptyChart, sumOf } from "./types.js";
import type { HomeChartEmpty, HomeChartResult } from "./types.js";

/** The parts of the retirement plan that are open to the person (rollout flags). */
interface OpenRetirementParts {
  countSpendingSteps: boolean;
  countFinalSalary: boolean;
  countLifetimeIsaBonus: boolean;
}

export interface SavedRetirement {
  plan: RetirementPageRows["retirementPlan"];
  parts: OpenRetirementParts;
}

const RETIREMENT_SOURCES = ["statePension", "pensions", "otherPots"] as const;
export type RetirementIncomeSource = (typeof RETIREMENT_SOURCES)[number];

export interface RetirementIncomeFigures extends HomeChartResult<"retirementIncome"> {
  /** The first age at which every source has started. */
  age: number;
  /** A year's income after Income Tax, in today's prices, at the middle growth rate. */
  yearly: number;
  sources: Array<{ source: RetirementIncomeSource; amount: number }>;
  /** What the person plans to spend a year at that age. */
  target: number | null;
}

export interface PensionPathFigures extends HomeChartResult<"pensionPath"> {
  retirementAge: number;
  /** One for each year from now to the retirement age. */
  points: Array<{ age: number; pots: RetirementGrowthBand<number> }>;
}

/** The person's retirement plan from the saved rows, or null while it lacks something. */
export function savedRetirementPlan(
  rows: Pick<HomeChartRows, "profile" | "accounts" | "budgetEntries" | "now">,
  { plan: retirementPlan, parts }: SavedRetirement,
): RetirementPlanResult | null {
  return computeRetirementPlan({
    ...retirementArgsFromRows(
      {
        userProfile: rows.profile ?? null,
        accounts: [...(rows.accounts ?? [])],
        budgetEntries: rows.budgetEntries ?? [],
        retirementPlan,
      },
      rows.now,
    ),
    ...parts,
  }).plan;
}

/** The target in force at an age: planned spending can change with age. */
const targetAt = (
  { targetYearlyIncome, spendingSteps }: RetirementPlanResult,
  age: number,
): number | null => {
  const step = spendingSteps
    .filter(({ fromAge }) => fromAge <= age)
    .reduce<RetirementPlanResult["spendingSteps"][number] | null>(
      (latest, next) => (latest && latest.fromAge > next.fromAge ? latest : next),
      null,
    );
  return targetYearlyIncome === null ? null : (step?.yearlyAmount ?? targetYearlyIncome);
};

/** Where a year's income in retirement would come from, once every source has started. */
export function selectRetirementIncome(
  plan: RetirementPlanResult | null,
): RetirementIncomeFigures | HomeChartEmpty {
  if (!plan) {
    return emptyChart("retirement");
  }
  const bySource = plan.incomeAfterTaxBySource;
  if (!bySource) {
    return emptyChart("retirementTax");
  }
  const amounts: Record<RetirementIncomeSource, number> = {
    statePension: bySource.statePensionGbp,
    pensions: bySource.pensionsGbp.middle,
    otherPots: bySource.otherPotsGbp.middle,
  };
  const sources = RETIREMENT_SOURCES.flatMap((source) =>
    amounts[source] > 0 ? [{ source, amount: amounts[source] }] : [],
  );
  return sources.length > 0
    ? {
        kind: "retirementIncome",
        parts: [],
        age: bySource.age,
        yearly: sumOf(sources.map(({ amount }) => amount)),
        sources,
        target: targetAt(plan, bySource.age),
      }
    : emptyChart("retirement");
}

/** What the pots in the retirement plan could grow to by the retirement age, in today's prices. */
export function selectPensionPath(
  plan: RetirementPlanResult | null,
): PensionPathFigures | HomeChartEmpty {
  if (!plan) {
    return emptyChart("retirement");
  }
  if (plan.yearsToRetirement < 1) {
    return emptyChart("retired");
  }
  if (plan.projectedPotAtRetirementGbp.higher <= 0) {
    return emptyChart("retirement");
  }
  return {
    kind: "pensionPath",
    parts: [],
    retirementAge: plan.retirementAge,
    points: plan.accumulation.map(({ age, potGbp }) => ({ age, pots: potGbp })),
  };
}
