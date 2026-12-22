import { PortfolioSnapshot } from "../portfolio.js";
import type { UkTaxYear } from "../types.js";
import { getUkMonth } from "../uk-tax-year-calendar.js";
import { selectBudgetFigures } from "./budget-figures.js";
import type { BudgetFigures } from "./budget-figures.js";
import type { Figure } from "./figure.js";
import type { FinancialPictureInput } from "./input.js";
import { selectMonthsOfCover } from "./selectors/months-of-cover.js";
import type { MonthsOfCover } from "./selectors/months-of-cover.js";
import { selectConsumerDebtTotal, selectNetWorth } from "./selectors/portfolio-totals.js";
import type { NetWorthTotals } from "./selectors/portfolio-totals.js";

/** Net worth, the budget, breathing room and what is owed: the figures Home leads with. */
export interface HeadlineFigures extends BudgetFigures {
  netWorth: NetWorthTotals;
  monthsOfCover: Figure<MonthsOfCover>;
  /** Cards, loans, overdrafts and overdrawn current accounts, or null at £0 or less. */
  consumerDebtTotal: number | null;
}

export interface HeadlineFiguresOptions {
  taxYear?: UkTaxYear;
  /** Reuse a snapshot the caller already built from the same rows. */
  snapshot?: PortfolioSnapshot;
  /** The date the budget's month is read from. Defaults to now. */
  asOf?: Date;
}

/**
 * The headline figures on their own. `buildFinancialPicture` reads these and adds every other
 * figure, so the two cannot differ. A page that shows only these (the marketing site's samples)
 * calls this: the whole picture brings the code of every figure Flump works out, and grows each
 * time one is added.
 */
export function selectHeadlineFigures(
  input: FinancialPictureInput,
  opts: HeadlineFiguresOptions = {},
): HeadlineFigures {
  const snapshot = opts.snapshot ?? new PortfolioSnapshot(input.accounts, input.details);
  const figures = selectBudgetFigures(input, snapshot, {
    month: getUkMonth(opts.asOf ?? new Date()),
    taxYear: opts.taxYear,
  });
  return {
    ...figures,
    netWorth: selectNetWorth(snapshot, input.netWorthBasis),
    monthsOfCover: selectMonthsOfCover(figures.linked.rows, snapshot, input.breathingRoomChoices),
    consumerDebtTotal: selectConsumerDebtTotal(snapshot),
  };
}
