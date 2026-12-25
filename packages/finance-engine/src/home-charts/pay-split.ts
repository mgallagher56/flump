import type { FinancialPicture } from "../picture/build.js";
import { isFigureKnown } from "../picture/figure.js";
import type { PayPartKey } from "../picture/selectors/take-home.js";
import { shareOfTotal } from "../share-of-total.js";
import { emptyChart, sumOf } from "./types.js";
import type { HomeChartEmpty, HomeChartResult } from "./types.js";

/** What is kept, then what comes off in the order it is taken: the order Income draws them in. */
const PAY_ORDER = [
  "takeHome",
  "incomeTax",
  "nationalInsurance",
  "pension",
  "studentLoan",
] as const satisfies ReadonlyArray<PayPartKey>;

export interface PaySplitFigures extends HomeChartResult<"paySplit"> {
  /** A month's pay before tax. */
  total: number;
  kept: number;
  /** A part of £0 is left out. */
  shares: Array<{ part: PayPartKey; amount: number; share: string }>;
}

/** Where a month's pay before tax goes, from the same working as Income. */
export function selectPaySplit({ takeHome }: FinancialPicture): PaySplitFigures | HomeChartEmpty {
  if (!isFigureKnown(takeHome)) {
    return emptyChart("pay");
  }
  if (takeHome.value.basis !== "worked-out") {
    return emptyChart("salary");
  }
  const { monthlyParts } = takeHome.value;
  const parts = PAY_ORDER.filter((part) => monthlyParts[part] > 0);
  const total = sumOf(parts.map((part) => monthlyParts[part]));
  return total > 0
    ? {
        kind: "paySplit",
        parts: [],
        total,
        kept: monthlyParts.takeHome,
        shares: parts.map((part) => ({
          part,
          amount: monthlyParts[part],
          share: shareOfTotal(monthlyParts[part], total)?.label ?? "",
        })),
      }
    : emptyChart("pay");
}
