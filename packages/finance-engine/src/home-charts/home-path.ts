import { addBudgetMonths } from "../budget-dates.js";
import type { BudgetMonth } from "../budget-dates.js";
import { selectMortgagePageFromRows } from "../mortgage-page-rows.js";
import type { MortgagePageRows } from "../mortgage-page-rows.js";
import { projectAmortisedBalance } from "../mortgage.js";
import { emptyChart, roundPennies } from "./types.js";
import type { HomeChartEmpty, HomeChartResult } from "./types.js";

export interface HomePathFigures extends HomeChartResult<"homePath"> {
  /** The home's value today, which the chart keeps the same. */
  value: number;
  rate: number;
  /** A year apart, from this month to the month the mortgage ends. */
  points: Array<{ month: BudgetMonth; yours: number; owed: number }>;
  /** Owned or owed with someone else: the amounts are for the whole home. */
  isJoint: boolean;
}

/** How the home becomes the person's own as the mortgage is paid down, from the Mortgage page's figures. */
export function selectHomePath(
  rows: Pick<MortgagePageRows, "accounts" | "details" | "profile" | "today">,
  thisMonth: BudgetMonth,
): HomePathFigures | HomeChartEmpty {
  const {
    isBtl,
    savedPropertyValue: value,
    loanAmount,
    interestRate: rate,
    remainingTerm,
    mortgageType,
    currentMonthlyPayment,
    mortgageSharePercent,
    homeSharePercent,
    homeAmbiguous,
  } = selectMortgagePageFromRows(rows);
  const months = Math.round(remainingTerm * 12);
  if (!isBtl && homeAmbiguous) {
    return emptyChart("whichHome");
  }
  if (isBtl || value <= 0 || loanAmount <= 0 || currentMonthlyPayment <= 0 || months < 1) {
    return emptyChart("mortgage");
  }
  if (mortgageType === "interest-only") {
    return emptyChart("interestOnly");
  }
  if (loanAmount >= value) {
    return emptyChart("noEquity");
  }
  const every = [...Array.from({ length: Math.ceil(months / 12) }, (_, year) => year * 12), months];
  return {
    kind: "homePath",
    parts: [],
    value,
    rate,
    points: every.map((month) => {
      // The last payment clears what rounding leaves.
      const owed =
        month === months
          ? 0
          : projectAmortisedBalance({
              balanceGbp: loanAmount,
              interestRateApr: rate,
              monthlyPaymentGbp: currentMonthlyPayment,
              months: month,
            });
      return {
        month: addBudgetMonths(thisMonth, month),
        owed,
        yours: roundPennies(value - owed),
      };
    }),
    isJoint: mortgageSharePercent !== null || homeSharePercent !== null,
  };
}
