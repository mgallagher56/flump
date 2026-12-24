import type { BudgetEntryItem } from "./ai-context-pack.js";
import {
  addBudgetMonths,
  budgetAmountInMonth,
  budgetLinesInMonth,
  budgetLineTiming,
} from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { isFigureKnown } from "./picture/figure.js";
import {
  budgetRowLanding,
  budgetRowMonthly,
  selectBudgetTotals,
} from "./picture/selectors/budget-totals.js";

/** How far ahead "What changes next" looks: this month's changes are already in the figures. */
export const BUDGET_CHANGES_AHEAD_MONTHS = 12;

/** One line that starts, ends or changes its amount. */
export interface BudgetLineChange {
  /** The line's id in the budget's rows. */
  id: string;
  name: string;
  isIncome: boolean;
  kind: "starts" | "ends" | "changes";
  /** Pounds a month at the person's share, before and after. 0 on the side it is not running. */
  monthlyBefore: number;
  monthlyAfter: number;
  /** A linked line whose saved figure is not set: neither amount is a figure. */
  notSet: boolean;
  /** Only on a line that happens once: its whole amount at the person's share, and its due month. */
  oneOff?: { month: BudgetMonth; amount: number };
}

/** A month whose budget differs from the month before it. */
export interface BudgetMonthChange {
  /** The first month the change counts: a line whose last month is August is here in September. */
  month: BudgetMonth;
  changes: Array<BudgetLineChange>;
  /**
   * Left over that month with every line running then, by the budget's own totals, or null when it
   * is not known (a linked line not set) or the budget has no income then.
   */
  leftOver: number | null;
}

function changeInto(row: BudgetEntryItem, month: BudgetMonth): BudgetLineChange | null {
  const previous = addBudgetMonths(month, -1);
  const monthlyIn = (m: BudgetMonth) =>
    budgetLineTiming(row, m) === "running"
      ? budgetRowMonthly({ ...row, amount: budgetAmountInMonth(row, m) })
      : null;
  const before = monthlyIn(previous);
  const after = monthlyIn(month);
  const kind =
    before === null && after !== null
      ? "starts"
      : before !== null && after === null
        ? "ends"
        : before !== after
          ? "changes"
          : null;
  if (kind === null) {
    return null;
  }
  const change: BudgetLineChange = {
    id: row.id,
    name: row.name,
    isIncome: row.isIncome,
    kind,
    monthlyBefore: before ?? 0,
    monthlyAfter: after ?? 0,
    notSet: row.notSet === true,
  };
  if (row.oneOff && row.endMonth) {
    change.oneOff = { month: row.endMonth, amount: budgetRowLanding(row, row.endMonth) };
  }
  return change;
}

/**
 * What changes in the budget over the next months (budget lines with dates, 22 Dec 2026): each
 * month where a line starts, ends or changes its amount, with the lines and what is left over that
 * month. Facts from the person's own dates: it looks at nothing else that could change, such as
 * pay, prices or a rate. `rows` is every line whatever its dates (`LinkedBudgetRows.everyMonth`).
 * Empty when no line has a date in that time.
 */
export function selectBudgetChangesAhead(
  rows: ReadonlyArray<BudgetEntryItem>,
  month: BudgetMonth,
  months: number = BUDGET_CHANGES_AHEAD_MONTHS,
): Array<BudgetMonthChange> {
  const ahead: Array<BudgetMonthChange> = [];
  for (let step = 1; step <= months; step++) {
    const next = addBudgetMonths(month, step);
    const changes = rows.flatMap((row) => changeInto(row, next) ?? []);
    if (changes.length === 0) {
      continue;
    }
    const totals = selectBudgetTotals(budgetLinesInMonth(rows, next));
    ahead.push({
      month: next,
      changes,
      leftOver: isFigureKnown(totals) && totals.value.hasIncome ? totals.value.surplus : null,
    });
  }
  return ahead;
}
