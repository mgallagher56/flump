import type { FigureWorking, FigureWorkingPart } from "../../figure-working.js";
import { FIGURE_WORKINGS_BUILT, OMITTED_FIGURE_WORKING } from "../../figure-workings-switch.js";
import type { PortfolioSnapshot, ResolvedAccount } from "../../portfolio.js";

/** Saving and Investment accounts in total. Pounds, plain numbers (not a Figure). */
export interface SavingsTotals {
  /** Balances at the user's share, as the Savings page and net worth read them (SD-2). */
  balance: number;
  /** Monthly amounts saved into these accounts, at the user's share. */
  monthlyContributions: number;
  /** How many Saving and Investment accounts there are. */
  accountCount: number;
  /**
   * Balance-weighted interest rate, or null (never a default) when the balance is not above 0 or
   * any counted account has no saved rate: an unknown rate is not 0%.
   */
  weightedRate: number | null;
  working: FigureWorking;
}

/** The stored account types the Savings page and the Dashboard list as savings. */
const SAVINGS_TYPES: ReadonlySet<string> = new Set(["Saving", "Investment"]);

/** The accounts `selectSavingsTotals` adds up. */
export const savingsAccounts = (snapshot: PortfolioSnapshot): Array<ResolvedAccount> =>
  snapshot
    .getResolvedAccounts()
    .filter((a) => SAVINGS_TYPES.has(a.rawType) && a.category !== "childSavings");

/**
 * Totals over the stored "Saving" and "Investment" accounts, the same accounts the Savings page
 * and the Dashboard list. A child's money is not the person's, so marked accounts are left out.
 *
 * `monthlyContributions` sums the snapshot's resolved `monthlyContribution`, which is already
 * scaled by the account's share. That is the figure the Savings page shows
 * (`totalMonthlySavingAtShare`); the Dashboard summed the whole stored amount, which differs only
 * for a joint account. An account with no stored amount adds 0.
 */
export function selectSavingsTotals(snapshot: PortfolioSnapshot): SavingsTotals {
  const accounts = savingsAccounts(snapshot);
  const balance = accounts.reduce((sum, a) => sum + a.nominalBalance, 0);
  const monthlyContributions = accounts.reduce((sum, a) => sum + a.monthlyContribution, 0);
  return {
    balance,
    monthlyContributions,
    accountCount: accounts.length,
    weightedRate: weightedRateOf(accounts, balance),
    working: FIGURE_WORKINGS_BUILT
      ? savingsTotalWorking(accounts, balance)
      : OMITTED_FIGURE_WORKING,
  };
}

/**
 * Weights each account's saved rate by its balance, over the same accounts the balance counts.
 * No balance, or any account with no saved rate, means no rate: never a substituted default.
 * Rounded to 2 decimal places, as PortfolioSnapshot.getWeightedSavingsRate rounds.
 */
function weightedRateOf(accounts: ReadonlyArray<ResolvedAccount>, balance: number): number | null {
  if (balance <= 0) {
    return null;
  }
  if (accounts.some((a) => !a.interestRateKnown)) {
    return null;
  }
  const weightedSum = accounts.reduce((sum, a) => sum + a.nominalBalance * a.interestRate, 0);
  return Math.round((weightedSum / balance) * 100) / 100;
}

/** The total savings working, over the accounts `selectSavingsTotals` counts. */
function savingsTotalWorking(
  accounts: ReadonlyArray<ResolvedAccount>,
  balance: number,
): FigureWorking {
  const parts: Array<FigureWorkingPart> = accounts.map((a) => ({
    labelKey: a.id,
    label: a.name,
    sign: "+",
    amount: a.nominalBalance,
  }));
  const hasJoint = accounts.some((a) => a.sharePercent < 100);

  return {
    kind: "sum",
    figureLabel: "total savings",
    parts,
    total: balance,
    resultLabel: "in savings in total",
    notes: hasJoint ? ["Joint accounts count your share only."] : undefined,
  };
}
