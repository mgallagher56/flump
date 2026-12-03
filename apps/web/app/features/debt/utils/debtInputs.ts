import { debtLeftOver } from "@flump/finance-engine";
import type {
  FigureWorking,
  FinancialPicture,
  RawAccount,
  RawAccountDetail,
} from "@flump/finance-engine";
import type { BudgetEntry } from "~/types/budget";
import { buildWorkspacePicture, knownOrNull } from "~/utils/financialPicture";

export interface DebtInputs {
  /** The budget's monthly surplus, or null with no budget entries or no income row. */
  monthlySurplus: number | null;
  /**
   * What that figure leaves out (a student loan plan with no published threshold, left out of
   * the linked take-home pay), or null. Said beside it, never dropped silently.
   */
  monthlySurplusLeavesOut: string | null;
  /** Current plus saving account balances (liquid cash). */
  liquidSavings: number;
  /** Monthly essential spending, or null when the user has no budget entries. */
  monthlyEssentialExpenses: number | null;
  /** Total debt: cards, loans and overdrawn current accounts (the dashboard's figure too). */
  totalDebt: number;
  /** Explained-figure working from the calculation that produced `totalDebt` (Law 16). */
  totalDebtWorking: FigureWorking | null;
}

/**
 * Debt-page inputs, read from the one financial picture so they match every other page. The Debt
 * loader passes the picture the shared loader built (audit slice 3), so nothing is rebuilt.
 */
export function debtInputsFromPicture(picture: FinancialPicture): DebtInputs {
  const budget = knownOrNull(picture.budget);
  return {
    ...debtLeftOver(picture.budget),
    liquidSavings: picture.netWorth.liquidCash,
    monthlyEssentialExpenses: budget?.essentials ?? null,
    totalDebt: picture.debt.consumerDebt,
    totalDebtWorking: picture.debt.consumerDebtWorking,
  };
}

/** The same inputs from saved rows, for a caller that has no picture yet (tests, stories). */
export function buildDebtInputs(
  accounts: Array<RawAccount> | null | undefined,
  accountDetails: Array<RawAccountDetail> | null | undefined,
  budgetEntries: Array<BudgetEntry> | null | undefined,
  // The profile, so the budget's linked take-home and housing rows count here as on every page.
  userProfile?: unknown,
): DebtInputs {
  return debtInputsFromPicture(
    buildWorkspacePicture({ userProfile, accounts, accountDetails, budgetEntries }),
  );
}
