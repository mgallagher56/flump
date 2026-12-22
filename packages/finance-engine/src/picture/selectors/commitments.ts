import type { BudgetEntryItem } from "../../ai-context-pack.js";
import type { PortfolioSnapshot } from "../../portfolio.js";
import { debtPaymentMatcher } from "./account-link-offers.js";
import { budgetRowMonthly, SAVINGS_CATEGORY } from "./budget-totals.js";

/** What has to be paid each month before anything is free to spend. Pounds a month. */
export interface EssentialCommitments {
  /** Essential budget rows, leaving out savings and debt-payment rows. */
  essentialsExcludingDebt: number;
  /** Minimum payments on debt accounts (stored, or estimated where none is stored). */
  accountMinimums: number;
  /** True when at least one account minimum is an estimate. */
  minimumsEstimated: boolean;
  /** Budget rows that pay a debt (`debtPaymentMatcher`), wherever they are saved. */
  budgetDebtPayments: number;
  /** The rows `budgetDebtPayments` adds up, so no other figure counts them as spending again. */
  debtPaymentRowIds: ReadonlyArray<string>;
  /**
   * The larger of account minimums and budgeted debt payments, so a payment recorded in both
   * places is counted once. A row known by name to pay one debt is set against that debt alone, so
   * it never stands for the others' payments; one that fits several is set against those together.
   */
  debtCommitment: number;
  /** essentialsExcludingDebt + debtCommitment. Savings rows are never in it. */
  total: number;
  /**
   * Savings rows flagged essential (owner item 28): a regular saving the person would keep paying
   * if income stopped. Breathing room counts it with the essentials; safe to spend already takes
   * every savings row off as planned savings, so it is kept out of `total`.
   */
  essentialSavings: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Debts that budget rows name, and what those rows pay between them. */
interface PaidGroup {
  ids: ReadonlySet<string>;
  paid: number;
}

/** A row's payment, and the debts it may pay (`DebtPaymentMatch`). */
interface DebtPayment {
  ids: ReadonlyArray<string>;
  paid: number;
}

/**
 * Sorts the payments into groups of debts, so no debt is paid twice while another looks unpaid. A
 * debt that a row names on its own keeps its own group: paying extra on it never covers another
 * debt. A row that fits several goes to those no such row has, and rows that share one of those are
 * taken together. A row that names no debt joins no group.
 */
function paidGroups(payments: ReadonlyArray<DebtPayment>): Array<PaidGroup> {
  const own = new Set(payments.flatMap(({ ids }) => (ids.length === 1 ? ids : [])));
  let groups: Array<PaidGroup> = [];
  for (const { ids, paid } of payments) {
    const free = ids.length > 1 ? ids.filter((id) => !own.has(id)) : [];
    const debts = free.length > 0 ? free : ids;
    if (debts.length === 0) {
      continue;
    }
    const shares = (group: PaidGroup) => debts.some((id) => group.ids.has(id));
    const joined = groups.filter(shares);
    groups = [
      ...groups.filter((group) => !shares(group)),
      {
        ids: new Set([...debts, ...joined.flatMap((group) => [...group.ids])]),
        paid: joined.reduce((sum, group) => sum + group.paid, paid),
      },
    ];
  }
  return groups;
}

/**
 * Shared by safe to spend and months of cover so both use the same essentials. Not a figure of
 * its own: callers decide when it is unknown.
 */
export function essentialCommitments(
  budget: ReadonlyArray<BudgetEntryItem>,
  snapshot: PortfolioSnapshot,
): EssentialCommitments {
  const debtPaidBy = debtPaymentMatcher(snapshot);
  const debtPaymentRowIds: Array<string> = [];
  let essentialsExcludingDebt = 0;
  let budgetDebtPayments = 0;
  const debtPayments: Array<DebtPayment> = [];
  let essentialSavings = 0;
  for (const row of budget) {
    // A linked line that is not set has no figure; callers treat the budget as unknown first.
    if (row.isIncome || row.notSet) {
      continue;
    }
    const monthly = budgetRowMonthly(row);
    if (row.category === SAVINGS_CATEGORY) {
      if (row.isEssential) {
        essentialSavings += monthly;
      }
      continue;
    }
    const debt = debtPaidBy(row);
    if (debt) {
      debtPaymentRowIds.push(row.id);
      budgetDebtPayments += monthly;
      debtPayments.push({ ids: debt.accountIds, paid: monthly });
    } else if (row.isEssential) {
      essentialsExcludingDebt += monthly;
    }
  }
  const debts = snapshot.toDebtItems();
  const accountMinimums = debts.reduce((sum, d) => sum + (d.minimumPayment ?? 0), 0);
  const minimumsEstimated = debts.some((d) => d.minimumPaymentEstimated === true);
  // Each group takes the larger of its debts' minimums and its rows; the rest are taken together.
  let namedCommitment = 0;
  let namedMinimums = 0;
  let namedRows = 0;
  for (const { ids, paid } of paidGroups(debtPayments)) {
    const minimum = debts.reduce(
      (sum, d) => sum + (ids.has(d.id) ? (d.minimumPayment ?? 0) : 0),
      0,
    );
    namedCommitment += Math.max(minimum, paid);
    namedMinimums += minimum;
    namedRows += paid;
  }
  const debtCommitment =
    namedCommitment + Math.max(accountMinimums - namedMinimums, budgetDebtPayments - namedRows);
  return {
    essentialsExcludingDebt: round2(essentialsExcludingDebt),
    accountMinimums: round2(accountMinimums),
    minimumsEstimated,
    budgetDebtPayments: round2(budgetDebtPayments),
    debtPaymentRowIds,
    debtCommitment: round2(debtCommitment),
    total: round2(essentialsExcludingDebt + debtCommitment),
    essentialSavings: round2(essentialSavings),
  };
}
