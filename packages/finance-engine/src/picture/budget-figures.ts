import type { BudgetEntryItem } from "../ai-context-pack.js";
import type { BudgetMonth } from "../budget-dates.js";
import type { PortfolioSnapshot, RawAccount } from "../portfolio.js";
import type { UkTaxYear } from "../types.js";
import type { Figure } from "./figure.js";
import type { ProfileFacts } from "./input.js";
import { selectBudgetTotals } from "./selectors/budget-totals.js";
import type { BudgetTotals } from "./selectors/budget-totals.js";
import { selectHousingPayment } from "./selectors/housing-cost.js";
import type { HousingPayment } from "./selectors/housing-cost.js";
import { withLinkedBudgetRows } from "./selectors/linked-budget-rows.js";
import type { LinkedBudgetRows } from "./selectors/linked-budget-rows.js";
import { selectTakeHome, takeHomeLeavesOut } from "./selectors/take-home.js";
import type { TakeHome } from "./selectors/take-home.js";

/** The take-home, the housing payment, the budget with its linked lines, and its totals. */
export interface BudgetFigures {
  takeHome: Figure<TakeHome>;
  housingPayment: HousingPayment | null;
  linked: LinkedBudgetRows;
  budget: Figure<BudgetTotals>;
}

/**
 * The budget's figures from saved facts and rows: the one assembly `buildFinancialPicture` and the
 * mobile app's strip (`selectHomeStripFromRows`) share, so both count the same lines (E12 S5b).
 */
export function selectBudgetFigures(
  input: { profile: ProfileFacts; accounts: Array<RawAccount>; budget: Array<BudgetEntryItem> },
  snapshot: PortfolioSnapshot,
  /** `month` is the month the budget is counted in (`getUkMonth`): no caller can leave it out. */
  opts: { month: BudgetMonth; taxYear?: UkTaxYear },
): BudgetFigures {
  const takeHome = selectTakeHome(input.profile, { taxYear: opts.taxYear });
  const housingPayment = selectHousingPayment(
    input.profile,
    snapshot,
    input.accounts,
    input.budget,
  );
  const linked = withLinkedBudgetRows(input.budget, {
    takeHome,
    housing: housingPayment,
    accounts: snapshot,
    month: opts.month,
  });
  return {
    takeHome,
    housingPayment,
    linked,
    budget: selectBudgetTotals(linked.rows, takeHomeLeavesOut(takeHome)),
  };
}
