import {
  buildDebtFreeDateWorking,
  buildDebtMinimumsWorking,
  calculateDebtSchedule,
  normalizeDebtItem,
} from "../../debt-payoff.js";
import type { DebtFreeDateOutcome } from "../../debt-payoff.js";
import type { FigureWorking } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import { isHighInterestDebt } from "../../health-score.js";
import type { PortfolioSnapshot } from "../../portfolio.js";
import type { DebtItem, PromoRevertAssumption } from "../../types.js";
import {
  buildConsumerDebtWorking,
  consumerDebtLeavesOut,
  selectConsumerDebtTotal,
} from "./portfolio-totals.js";

export interface DebtSummary {
  totalDebt: number;
  debtCount: number;
  highInterestCount: number;
  monthlyMinimumTotal: number;
  /** True when any minimum payment is an estimate rather than a stored figure. */
  monthlyMinimumEstimated: boolean;
  /** Month and year the debts clear on minimum payments, or null when that is not achievable. */
  debtFreeDate: string | null;
  /** Interest paid on the same minimum-only schedule, or null whenever the date is null. */
  totalInterest: number | null;
  /**
   * Debts whose 0% deal ends inside that schedule with no rate saved for after it, so the
   * assumed rate (`ASSUMED_PROMO_REVERT_APR_PCT`) is charged. Empty when nothing is assumed.
   */
  promoRevertAssumed: Array<PromoRevertAssumption>;
  debts: Array<DebtItem>;
  workings: {
    totalDebt: FigureWorking;
    debtFreeDate: FigureWorking;
    monthlyMinimumTotal: FigureWorking;
  };
}

/**
 * Consumer debt only (mortgages and student loans are left out), on minimum payments alone:
 * the avalanche order with no extra payment, the schedule the Debt page and the Dashboard show.
 * Returns null when there is no consumer debt.
 *
 * No date (and no interest) when any APR is unknown, since an unset APR is modelled as 0% and
 * would give an optimistic date, or when minimum payments do not pay it off within 30 years.
 */
export function selectDebtSummary(
  snapshot: PortfolioSnapshot,
  asOf: Date = new Date(),
  { ukRules = true }: { ukRules?: boolean } = {},
): DebtSummary | null {
  const debts = snapshot.toDebtItems();
  // No debt account, no summary: an overdrawn current account alone has no debt to plan (the
  // Debt page, DebtWidget and the debt-free date read this). Home's owed card does not need one.
  if (debts.length === 0) {
    return null;
  }
  const totalDebt = selectConsumerDebtTotal(snapshot);
  if (totalDebt === null) {
    return null;
  }

  const aprUnknown = debts.some((d) => d.aprKnown === false);
  const minimumOnly = calculateDebtSchedule(
    debts.map((d) => normalizeDebtItem(d)),
    0,
    "AVALANCHE",
    { referenceDate: asOf },
  );
  const outcome: DebtFreeDateOutcome = aprUnknown
    ? { noDateReason: "APR_UNKNOWN" }
    : minimumOnly.payoffAchievable
      ? { debtFreeDate: minimumOnly.debtFreeDate }
      : { noDateReason: minimumOnly.unachievableReason };
  const debtFreeDate = "debtFreeDate" in outcome ? outcome.debtFreeDate : null;
  const monthlyMinimumTotal = debts.reduce((sum, d) => sum + (d.minimumPayment ?? 0), 0);
  const monthlyMinimumEstimated = debts.some((d) => d.minimumPaymentEstimated === true);

  return {
    totalDebt,
    debtCount: debts.length,
    highInterestCount: debts.filter((d) => isHighInterestDebt(d)).length,
    monthlyMinimumTotal,
    monthlyMinimumEstimated,
    debtFreeDate,
    totalInterest: debtFreeDate === null ? null : minimumOnly.totalInterestPaidGbp,
    promoRevertAssumed: minimumOnly.promoRevertAssumed,
    debts,
    workings: FIGURE_WORKINGS_BUILT
      ? debtSummaryWorkings(snapshot, {
          debts,
          totalDebt,
          outcome,
          monthlyMinimumTotal,
          monthlyMinimumEstimated,
          promoRevertAssumed: minimumOnly.promoRevertAssumed,
          ukRules,
        })
      : OMITTED_DEBT_SUMMARY_WORKINGS,
  };
}

type DebtSummaryWorkings = DebtSummary["workings"];

const OMITTED_DEBT_SUMMARY_WORKINGS: DebtSummaryWorkings = {
  totalDebt: OMITTED_FIGURE_WORKING,
  debtFreeDate: OMITTED_FIGURE_WORKING,
  monthlyMinimumTotal: OMITTED_FIGURE_WORKING,
};

/** The three debt summary workings, from the figures `selectDebtSummary` has worked out. */
function debtSummaryWorkings(
  snapshot: PortfolioSnapshot,
  {
    debts,
    totalDebt,
    outcome,
    monthlyMinimumTotal,
    monthlyMinimumEstimated,
    promoRevertAssumed,
    ukRules,
  }: Pick<
    DebtSummary,
    "debts" | "totalDebt" | "monthlyMinimumTotal" | "monthlyMinimumEstimated" | "promoRevertAssumed"
  > & { outcome: DebtFreeDateOutcome; ukRules: boolean },
): DebtSummaryWorkings {
  return {
    totalDebt: buildConsumerDebtWorking(snapshot, { ukRules }) ?? {
      kind: "sum",
      figureLabel: "what you owe",
      parts: debts.map((d) => ({
        labelKey: d.id,
        label: d.name,
        sign: "+",
        amount: d.balance ?? d.balanceGbp ?? 0,
      })),
      total: totalDebt,
      resultLabel: "you owe in total",
      notes: [consumerDebtLeavesOut(snapshot, ukRules)],
    },
    debtFreeDate: buildDebtFreeDateWorking({
      outcome,
      monthlyMinimumTotal,
      promoRevertAssumed: promoRevertAssumed.length > 0,
      minimumEstimated: monthlyMinimumEstimated,
    }),
    monthlyMinimumTotal: buildDebtMinimumsWorking({
      debts,
      monthlyMinimumTotal,
      minimumEstimated: monthlyMinimumEstimated,
    }),
  };
}
