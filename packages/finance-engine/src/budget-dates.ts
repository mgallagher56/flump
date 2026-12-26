/**
 * Budget lines with dates (owner, 22 Dec 2026): a line can start, end or change its amount in a
 * month the person picks. This file holds the shape, the one saving rule and the one answer to
 * "is this line running in that month, and at what amount". No imports, so the API contract can
 * check a write with the same rule without bringing the tax engine into the web app's first load.
 *
 * The month is applied to a budget in one place, `withLinkedBudgetRows`: every figure reads the
 * rows it returns, so no selector filters by month itself and no two totals can disagree.
 */

/** A calendar month, "YYYY-MM". Months compare in order as strings. */
export type BudgetMonth = string;

/** A new amount from a month on, in the line's own frequency. */
export interface BudgetAmountChange {
  /** The first month at this amount. */
  month: BudgetMonth;
  amount: number;
  /** Counted every month, not in the line's due months. Only a what-if plan sets it. */
  everyMonth?: boolean;
}

/** The dates a budget line can hold. All missing or empty: the line always counts, unchanged. */
export interface BudgetLineDates {
  /** The first month the line counts, in full. Null: it has always been there. */
  startMonth?: BudgetMonth | null;
  /** The last month the line counts, in full. Null: no end. */
  endMonth?: BudgetMonth | null;
  /** Later amounts, earliest first. The line's own amount counts until the first of them. */
  amountChanges?: ReadonlyArray<BudgetAmountChange> | null;
}

/** When a yearly line is paid, and whether a line happens once (yearly and one-off bills). */
export interface BudgetBillFields {
  /** The calendar months a yearly line is paid in, 1 to 12, in order. Empty: not said. */
  dueMonths?: ReadonlyArray<number> | null;
  oneOff?: boolean | null;
  /** The day of the month a cost leaves the person's account, 1 to 31. It moves no figure. */
  paymentDay?: number | null;
}

/** The most changes of amount one line can hold. */
export const MAX_BUDGET_AMOUNT_CHANGES = 24;

/**
 * The longest budget line or category name a save accepts (a name saved before the limit can be
 * longer). It leaves room for a real name and little for text written to steer an AI app the user
 * connects. It is one guard of several: hidden characters are taken out before such an app reads a
 * name (`visibleText`), and names reach it marked as data.
 */
export const MAX_BUDGET_NAME_LENGTH = 64;

/** A name taken from elsewhere (an account's, up to 120 characters) cut to fit a budget line. */
export function fitBudgetName(name: string): string {
  return (
    name
      .trim()
      .slice(0, MAX_BUDGET_NAME_LENGTH)
      // Half an emoji left by the cut.
      .replace(/[\uD800-\uDBFF]$/, "")
      .trim()
  );
}

const BUDGET_MONTH_PATTERN = /^[12]\d{3}-(?:0[1-9]|1[0-2])$/;

/** A real month in "YYYY-MM" form, from 1000 to 2999. */
export function isBudgetMonth(value: unknown): value is BudgetMonth {
  return typeof value === "string" && BUDGET_MONTH_PATTERN.test(value);
}

/** The month `count` calendar months after `month` (before it when negative). */
export function addBudgetMonths(month: BudgetMonth, count: number): BudgetMonth {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + count;
  const year = Math.floor(index / 12);
  return `${year}-${String(index - year * 12 + 1).padStart(2, "0")}`;
}

export type BudgetDatesProblem =
  /** Not a month. */
  | "month"
  /** The line ends before it starts. */
  | "order"
  /** A change of amount falls in or before the first month, or after the last. */
  | "changeOutside"
  /** Two changes of amount in one month. */
  | "changeTwice";

/**
 * Why a line's dates cannot be saved, or null when they can. A change in the start month is
 * refused because the line's own amount would then never count. The backend and both apps check
 * with this one rule.
 */
export function budgetDatesProblem(line: BudgetLineDates): BudgetDatesProblem | null {
  const start = line.startMonth ?? null;
  const end = line.endMonth ?? null;
  const changes = line.amountChanges ?? [];
  if (
    (start !== null && !isBudgetMonth(start)) ||
    (end !== null && !isBudgetMonth(end)) ||
    !changes.every((change) => isBudgetMonth(change.month))
  ) {
    return "month";
  }
  if (start !== null && end !== null && start > end) {
    return "order";
  }
  if (
    changes.some(({ month }) => (start !== null && month <= start) || (end !== null && month > end))
  ) {
    return "changeOutside";
  }
  return new Set(changes.map((change) => change.month)).size < changes.length
    ? "changeTwice"
    : null;
}

export function isBudgetPaymentDay(value: unknown): value is number {
  return Number.isInteger(value) && Number(value) >= 1 && Number(value) <= 31;
}

/** Whether a line can hold a payment day: a cost with a known month. A linked one is monthly, whatever it stores. */
export function takesBudgetPaymentDay(
  line: BudgetBillFields & { frequency: string; isIncome?: boolean; linkKind?: string | null },
): boolean {
  return (
    line.isIncome !== true &&
    (Boolean(line.linkKind) ||
      line.frequency === "monthly" ||
      (line.frequency === "annual" && (line.oneOff === true || (line.dueMonths ?? []).length > 0)))
  );
}

export type BudgetBillProblem =
  | "dueMonths"
  | "dueMonthsYearly"
  | "oneOffMonths"
  | "oneOffPlain"
  | "oneOffIncome";

/** Why a line's due months or one-off mark cannot be saved, or null when they can. */
export function budgetBillProblem(
  line: BudgetBillFields &
    BudgetLineDates & { frequency: string; linkKind?: string | null; isIncome?: boolean },
): BudgetBillProblem | null {
  const dueMonths = line.dueMonths ?? [];
  const yearly = line.frequency === "annual" && !line.linkKind;
  if (
    !dueMonths.every((month) => Number.isInteger(month) && month >= 1 && month <= 12) ||
    new Set(dueMonths).size < dueMonths.length
  ) {
    return "dueMonths";
  }
  if (dueMonths.length > 0 && (!yearly || line.oneOff)) {
    return "dueMonthsYearly";
  }
  if (!line.oneOff) {
    return null;
  }
  if (!yearly || (line.amountChanges ?? []).length > 0) {
    return "oneOffPlain";
  }
  if (!line.startMonth || !line.endMonth) {
    return "oneOffMonths";
  }
  return line.isIncome && line.startMonth !== line.endMonth ? "oneOffIncome" : null;
}

const monthNumber = (month: BudgetMonth) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5));

/** How many months a one-off is set aside over, its due month included; null for any other line. */
export function budgetOneOffMonths(line: BudgetBillFields & BudgetLineDates): number | null {
  if (!line.oneOff || !isBudgetMonth(line.startMonth) || !isBudgetMonth(line.endMonth)) {
    return null;
  }
  return Math.max(1, monthNumber(line.endMonth) - monthNumber(line.startMonth) + 1);
}

/** Changes of amount, earliest first. No line has two in one month (`budgetDatesProblem`). */
export function sortedAmountChanges<C extends BudgetAmountChange>(
  changes: ReadonlyArray<C>,
): Array<C> {
  return [...changes].sort((a, b) => (a.month < b.month ? -1 : 1));
}

/** A line's first and last month, only those it has: a line without is copied exactly as it was. */
export function budgetLineMonths(line: { startMonth?: unknown; endMonth?: unknown }): {
  startMonth?: BudgetMonth;
  endMonth?: BudgetMonth;
} {
  const months: { startMonth?: BudgetMonth; endMonth?: BudgetMonth } = {};
  if (isBudgetMonth(line.startMonth)) {
    months.startMonth = line.startMonth;
  }
  if (isBudgetMonth(line.endMonth)) {
    months.endMonth = line.endMonth;
  }
  return months;
}

/** Where a line is in a month: not started, counting, or finished. */
export type BudgetLineTiming = "upcoming" | "running" | "ended";

export function budgetLineTiming(line: BudgetLineDates, month: BudgetMonth): BudgetLineTiming {
  if (line.startMonth && month < line.startMonth) {
    return "upcoming";
  }
  return line.endMonth && month > line.endMonth ? "ended" : "running";
}

/** The change of amount in force in a month, or undefined while the line's own amount counts. */
export function budgetChangeInMonth(
  line: Pick<BudgetLineDates, "amountChanges">,
  month: BudgetMonth,
): BudgetAmountChange | undefined {
  return sortedAmountChanges(line.amountChanges ?? [])
    .filter((change) => change.month <= month)
    .at(-1);
}

/** The line's amount in a month: its latest change on or before that month, else its own amount. */
export function budgetAmountInMonth(
  line: Pick<BudgetLineDates, "amountChanges"> & { amount: number },
  month: BudgetMonth,
): number {
  return budgetChangeInMonth(line, month)?.amount ?? line.amount;
}

/**
 * What saving a new amount for a month writes: the change in force then, or the line's own amount
 * while none is. So an amount typed on a row is the one that counts this month, and the months
 * before and after keep theirs.
 */
export function budgetAmountUpdate(
  line: Pick<BudgetLineDates, "amountChanges">,
  month: BudgetMonth,
  amount: number,
): { amount: number } | { amountChanges: Array<BudgetAmountChange> } {
  const changes = sortedAmountChanges(line.amountChanges ?? []);
  const inForce = changes.filter((change) => change.month <= month).at(-1);
  return inForce
    ? {
        amountChanges: changes.map((change) =>
          change === inForce ? { month: change.month, amount } : change,
        ),
      }
    : { amount };
}

/**
 * The line at its amount in a month, whether or not it is running then. The result holds no
 * changes, so its amount is never worked out twice. A line with none is returned as it is.
 */
export function budgetLineAt<T extends BudgetLineDates & BudgetBillFields & { amount: number }>(
  line: T,
  month: BudgetMonth,
): T {
  if (!line.amountChanges || line.amountChanges.length === 0) {
    return line;
  }
  const change = budgetChangeInMonth(line, month);
  const at = { ...line, amount: change?.amount ?? line.amount, amountChanges: [] };
  return change?.everyMonth ? { ...at, dueMonths: [] } : at;
}

/** The lines running in a month, each at its amount then. The one month filter. */
export function budgetLinesInMonth<
  T extends BudgetLineDates & BudgetBillFields & { amount: number },
>(lines: ReadonlyArray<T>, month: BudgetMonth): Array<T> {
  return lines.flatMap((line) =>
    budgetLineTiming(line, month) === "running" ? [budgetLineAt(line, month)] : [],
  );
}
