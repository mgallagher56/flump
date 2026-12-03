import type { BudgetEntryItem } from "../../ai-context-pack.js";
import { applyBudgetEntryShare } from "../../budget-entry-share.js";
import { figureKnown, figureUnknown } from "../figure.js";
import type { Figure } from "../figure.js";
import type { MissingKey } from "../input.js";

/** Monthly budget totals from saved budget rows. All amounts are pounds a month. */
export interface BudgetTotals {
  /** Budgeted income: the sum of income rows (not take-home from salary). */
  income: number;
  /** Non-income rows flagged essential, excluding savings rows. Includes debt-payment rows. */
  essentials: number;
  /** Non-income rows in the "savings" category, whatever their essential flag. */
  savings: number;
  /** Every other non-income row. */
  discretionary: number;
  /** Essentials plus discretionary. Savings is its own line. */
  outgoings: number;
  /** Income less outgoings less savings. Negative when spending is more than income. */
  surplus: number;
  /** Non-income rows in the "debt" category (already inside essentials or discretionary). */
  debtPayments: number;
  /** True when at least one income row exists. */
  hasIncome: boolean;
  /** True when at least one essential row has an amount above 0 (a £0 suggestion is not one). */
  hasEssentials: boolean;
}

export const SAVINGS_CATEGORY = "savings";
export const DEBT_CATEGORY = "debt";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * A budget row as the user's pounds a month. Weekly is 52/12 weeks a month; an unreadable amount
 * is 0. A joint row counts at the user's share (E34 C1, 50% when none is saved), income included.
 */
export function budgetRowMonthly(
  entry: Pick<BudgetEntryItem, "amount" | "frequency" | "ownership" | "sharePercent">,
): number {
  const amount = Number(entry.amount);
  const safe = Number.isFinite(amount) ? amount : 0;
  let monthly = safe;
  if (entry.frequency === "weekly") {
    monthly = (safe * 52) / 12;
  } else if (entry.frequency === "annual") {
    monthly = safe / 12;
  }
  return entry.ownership === "joint" ? applyBudgetEntryShare(monthly, entry) : monthly;
}

/**
 * What a linked line that cannot resolve is missing: the salary, the housing payment, or the
 * linked account's monthly amount (or the account itself, deleted or changed type).
 */
const NOT_SET_LINK_MISSING: Record<NonNullable<BudgetEntryItem["linked"]>, MissingKey> = {
  take_home: "annualSalary",
  housing: "monthlyHousingCost",
  savings: "linkedAccountMonthly",
  debt: "linkedAccountMonthly",
};

/**
 * The one budget-totals selector. No rows means unknown, never £0. A linked line whose saved fact
 * is not set (`notSet`) makes the totals unknown too, naming the missing fact: its stored £0 is
 * never counted as a real figure.
 *
 * `takeHomeLeavesOut` (takeHomeLeavesOut) names what the take-home leaves out, such as a student
 * loan plan with no published threshold. When the linked take-home line is counted, the totals
 * carry it as an assumption, so income and left over say what they leave out.
 */
export function selectBudgetTotals(
  budget: ReadonlyArray<BudgetEntryItem>,
  takeHomeLeavesOut: ReadonlyArray<string> = [],
): Figure<BudgetTotals> {
  if (budget.length === 0) {
    return figureUnknown(["budget"], "not-set");
  }
  const notSet = new Set<MissingKey>();
  for (const row of budget) {
    if (row.notSet && row.linked) {
      notSet.add(NOT_SET_LINK_MISSING[row.linked]);
    }
  }
  if (notSet.size > 0) {
    return figureUnknown([...notSet], "not-set");
  }

  let income = 0;
  let essentials = 0;
  let savings = 0;
  let discretionary = 0;
  let debtPayments = 0;
  let hasIncome = false;
  let hasEssentials = false;

  for (const row of budget) {
    const monthly = budgetRowMonthly(row);
    if (row.isIncome) {
      if (monthly > 0) {
        hasIncome = true;
      }
      income += monthly;
      continue;
    }
    if (row.category === DEBT_CATEGORY) {
      debtPayments += monthly;
    }
    if (row.category === SAVINGS_CATEGORY) {
      savings += monthly;
    } else if (row.isEssential) {
      if (monthly > 0) {
        hasEssentials = true;
      }
      essentials += monthly;
    } else {
      discretionary += monthly;
    }
  }

  const totals: BudgetTotals = {
    income: round2(income),
    essentials: round2(essentials),
    savings: round2(savings),
    discretionary: round2(discretionary),
    outgoings: round2(essentials + discretionary),
    surplus: round2(income - essentials - discretionary - savings),
    debtPayments: round2(debtPayments),
    hasIncome,
    hasEssentials,
  };
  const takeHomeCounted = budget.some(
    (row) => row.linked === "take_home" && !row.notSet && budgetRowMonthly(row) > 0,
  );
  return takeHomeCounted && takeHomeLeavesOut.length > 0
    ? figureKnown<BudgetTotals>(totals, "assumption", [...takeHomeLeavesOut])
    : figureKnown<BudgetTotals>(totals);
}
