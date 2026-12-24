/**
 * The recorded expenses beside the trading or property allowance on a Self Assessment source page,
 * read by the website and the phone. Guidance only: it says which is larger and which the estimate
 * uses, never which to claim.
 */
import type {
  AllowanceComparison,
  PropertyAllowanceExclusion,
  TradingAllowanceExclusion,
} from "@flump/finance-engine/self-assessment";
import { moneyFormat } from "@flump/format";

/** Who cannot use each allowance, from GOV.UK's guidance (read 18 November 2026). */
const EXCLUSION_TEXT: Record<TradingAllowanceExclusion | PropertyAllowanceExclusion, string> = {
  partnership: "Income from a partnership you are a partner in.",
  "employer-or-connected":
    "A year with trading or property income from your employer, or your spouse's or civil partner's employer. The same goes for income from a company or partnership you, or someone connected to you, owns, controls or is a partner in.",
  "rent-a-room": "Income from letting a room in your own home under the Rent a Room Scheme.",
  "finance-cost-relief":
    "A year you claim the tax reduction for finance costs, such as mortgage interest, on residential property.",
};

const percent = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

export const ALLOWANCE_COMPARISON = {
  recorded: "Expenses you have recorded",
  /** Before the whole allowance, when the income caps it. */
  limitedTo: "Limited to your income because it is below the allowance of",
  sourceLink: "Tax-free allowances on property and trading income on GOV.UK",
} as const;

export interface AllowanceComparisonWordsInput {
  /** The engine's comparison for one source and tax year (`compareExpensesWithAllowance`). */
  comparison: AllowanceComparison;
  /** The allowance the page's estimate used for this source; null when there is no estimate. */
  allowanceUsedInEstimate: number | null;
  /** Rental: the person's share of the property, 0 to 100. */
  ownershipSharePct?: number;
  /** Rental: both routes give the same total tax, so the estimate keeps the recorded expenses. */
  routesTie?: boolean;
}

export interface AllowanceComparisonWords {
  title: string;
  rule: string;
  allowance: string;
  /** The allowance is capped by the income, so its figure is less than the whole allowance. */
  limited: boolean;
  /** Rental at less than the whole property. */
  share: string | null;
  /** Which is larger, and which the estimate uses when there is one. */
  comparison: string;
  rest: Array<string>;
  whoCannot: string;
  exclusions: Array<string>;
}

export function allowanceComparisonWords({
  comparison,
  allowanceUsedInEstimate,
  ownershipSharePct,
  routesTie = false,
}: AllowanceComparisonWordsInput): AllowanceComparisonWords {
  const rental = comparison.source === "rental";
  const allowance = rental ? "property allowance" : "trading allowance";
  const usesAllowance = (allowanceUsedInEstimate ?? 0) > 0;
  const larger =
    comparison.larger === "allowance"
      ? `The ${allowance} is larger than the expenses you have recorded.`
      : comparison.larger === "expenses"
        ? `The expenses you have recorded are larger than the ${allowance}.`
        : `The expenses you have recorded and the ${allowance} are the same.`;
  const used = usesAllowance ? allowance : "expenses you have recorded";
  // Said only when it is true: the deduction the estimate used is the larger of the two.
  const usedIsLarger = comparison.larger === (usesAllowance ? "allowance" : "expenses");
  const estimate = rental
    ? routesTie && !usesAllowance
      ? "The total tax is the same either way. Your Self Assessment estimate uses the expenses you have recorded."
      : `Your Self Assessment estimate compares the total tax each way and uses the ${used}, which gives the lower total.`
    : `Your Self Assessment estimate compares the two deductions and uses the ${used}${
        usedIsLarger ? ", which is larger" : ""
      }.`;
  const rest = ["The allowance replaces your expenses. It is not added to them."];
  // Only when it is true of the estimate: the allowance was used, not the expenses.
  if (comparison.withinFullRelief && usesAllowance) {
    rest.push(
      `Income of ${moneyFormat(0).format(comparison.allowance)} or less is covered in full by the allowance. You usually do not need to report it. HMRC still asks you to keep records.`,
    );
  }
  if (comparison.financeCostsExcluded) {
    rest.push(
      "Mortgage interest is not in these expenses. It gets its own tax reduction, which cannot be used with the allowance.",
    );
  }
  return {
    title: `Expenses and the ${allowance}`,
    rule: `You can deduct the expenses you have recorded or the ${allowance}, not both.`,
    allowance: rental ? "Property allowance" : "Trading allowance",
    limited: comparison.usableAllowance < comparison.allowance,
    share:
      rental && ownershipSharePct !== undefined && ownershipSharePct < 100
        ? `These figures are your ${percent.format(ownershipSharePct)}% share of the property.`
        : null,
    comparison: allowanceUsedInEstimate === null ? larger : `${larger} ${estimate}`,
    rest,
    whoCannot: `Who cannot use the ${allowance}`,
    exclusions: comparison.exclusions.map((id) => EXCLUSION_TEXT[id]),
  };
}
