import { goingOutShare } from "./budget-page.js";
import type { BudgetCategoryRank, GoingOutShare } from "./budget-page.js";
import { SAVINGS_CATEGORY } from "./picture/selectors/budget-totals.js";

export const BUDGET_GROUP_KEYS = ["housing", "debt", "bills", "expenses", "other"] as const;
export type BudgetGroupKey = (typeof BUDGET_GROUP_KEYS)[number];

export function budgetGroupKey(category: string): BudgetGroupKey {
  return BUDGET_GROUP_KEYS.find((key) => key !== "other" && key === category) ?? "other";
}

export interface BudgetCategoryGroup<R extends BudgetCategoryRank = BudgetCategoryRank> {
  key: BudgetGroupKey;
  rows: Array<R>;
  total: number;
  notSet: boolean;
}

/** Spending by ring slice, in slice order, with savings apart: they are not part of going out. */
export function groupBudgetCategories<R extends BudgetCategoryRank>(
  ranked: ReadonlyArray<R>,
): { spending: Array<BudgetCategoryGroup<R>>; savings: R | null } {
  const spending = BUDGET_GROUP_KEYS.flatMap((key): Array<BudgetCategoryGroup<R>> => {
    const rows = ranked.filter(
      (row) => row.category !== SAVINGS_CATEGORY && budgetGroupKey(row.category) === key,
    );
    return rows.length === 0
      ? []
      : [
          {
            key,
            rows,
            total: rows.reduce((sum, row) => sum + row.total, 0),
            notSet: rows.some((row) => row.notSet),
          },
        ];
  });
  return { spending, savings: ranked.find((row) => row.category === SAVINGS_CATEGORY) ?? null };
}

export interface BudgetRingSlice {
  key: BudgetGroupKey;
  monthly: number;
  share: GoingOutShare;
  /** Where the slice starts and ends on the ring, from 0 to 1, clockwise from the top. */
  start: number;
  end: number;
}

const SMALLEST_SLICE = 0.015;

/** The ring's slices, or null when going out is unknown or fewer than two groups have an amount. */
export function budgetRingSlices(
  spending: ReadonlyArray<Pick<BudgetCategoryGroup, "key" | "total" | "notSet">>,
  goingOut: number | null,
): Array<BudgetRingSlice> | null {
  if (spending.some((group) => group.notSet)) {
    return null;
  }
  const drawn = spending.flatMap(({ key, total }) => {
    const share = goingOutShare(total, goingOut);
    return share ? [{ key, monthly: total, share }] : [];
  });
  if (drawn.length < 2) {
    return null;
  }
  const sum = drawn.reduce((s, { monthly }) => s + monthly, 0);
  const sized = drawn.map((slice) => ({
    slice,
    size: Math.max(SMALLEST_SLICE, slice.monthly / sum),
  }));
  const whole = sized.reduce((s, { size }) => s + size, 0);
  let start = 0;
  return sized.map(({ slice, size }, i) => {
    const from = start;
    start = i === sized.length - 1 ? 1 : from + size / whole;
    return { ...slice, start: from, end: start };
  });
}
