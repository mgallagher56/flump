import { addBudgetMonths, budgetLinesInMonth } from "../budget-dates.js";
import { budgetPageCategories, rankBudgetCategories } from "../budget-page.js";
import { groupBudgetCategories } from "../budget-ring.js";
import type { BudgetGroupKey } from "../budget-ring.js";
import { isFigureKnown } from "../picture/figure.js";
import { selectBudgetTotals } from "../picture/selectors/budget-totals.js";
import { pieOf } from "./accounts.js";
import type { PieFigures } from "./accounts.js";
import { emptyChart, roundPennies } from "./types.js";
import type {
  HomeChartChoice,
  HomeChartSavedData,
  HomeChartEmpty,
  HomeChartMonth,
  HomeChartResult,
} from "./types.js";

/** The slices of a budget, in the order they are drawn. */
const BUDGET_PIE_KEYS = [
  "housing",
  "debt",
  "savings",
  "bills",
  "expenses",
  "other",
  "leftOver",
] as const satisfies ReadonlyArray<BudgetGroupKey | "savings" | "leftOver">;
export type BudgetPieKey = (typeof BUDGET_PIE_KEYS)[number];

const monthOf = (today: string): HomeChartMonth => today.slice(0, 7);

/**
 * Where a month's money goes. When more comes in than is planned the rest is a "left over" slice and
 * the pie is the money in; otherwise it is the money out.
 */
export function selectBudgetPie(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): PieFigures | HomeChartEmpty {
  const rows = budgetLinesInMonth(data.budgetRows, monthOf(data.today));
  const totals = selectBudgetTotals(rows);
  if (!isFigureKnown(totals)) {
    return emptyChart("budget");
  }
  const { spending } = groupBudgetCategories(
    rankBudgetCategories(budgetPageCategories([], rows), rows),
  );
  const { hasIncome, surplus, savings } = totals.value;
  const amountOf = (key: BudgetPieKey): number => {
    if (key === "leftOver") {
      return hasIncome ? Math.max(0, surplus) : 0;
    }
    return key === "savings" ? savings : (spending.find((group) => group.key === key)?.total ?? 0);
  };
  const amounts = BUDGET_PIE_KEYS.flatMap((key) => {
    const amount = roundPennies(amountOf(key));
    return amount > 0 ? [{ key, amount }] : [];
  });
  const parts = amounts.map(({ key, amount }) => ({ key, name: null, amount, owed: false }));
  if (!parts.some(({ key }) => key !== "leftOver")) {
    return emptyChart("budget");
  }
  const kept = amounts.filter(({ key }) => !choice.leftOut.includes(key));
  // What is left over is left over from every cost, so it has no slice once a cost is taken out.
  const allCosts = amounts.every(
    ({ key }) => key === "leftOver" || kept.some((k) => k.key === key),
  );
  const counted = allCosts ? kept : kept.filter(({ key }) => key !== "leftOver");
  const choices = allCosts ? parts : parts.filter(({ key }) => key !== "leftOver");
  const pie = pieOf(counted);
  return pie
    ? {
        kind: "pie",
        of: !allCosts
          ? "someOut"
          : hasIncome && surplus >= 0 && counted.length === amounts.length
            ? "moneyIn"
            : "moneyOut",
        parts: choices,
        ...pie,
      }
    : emptyChart("leftOut", choices);
}

export interface InAndOutMonth {
  month: HomeChartMonth;
  moneyIn: number;
  moneyOut: number;
  /** Below £0 when more goes out than comes in. */
  leftOver: number;
}

export interface InAndOutFigures extends HomeChartResult<"inAndOut"> {
  months: Array<InAndOutMonth>;
  /** The first month whose left over differs from this month's. Null when it stays the same. */
  firstChange: InAndOutMonth | null;
  countsSavings: boolean;
}

/**
 * Money in and out for each month ahead, from the dates on the budget's lines and nothing else: no
 * price, pay or rate is guessed.
 */
export function selectInAndOut(
  choice: HomeChartChoice,
  data: HomeChartSavedData,
): InAndOutFigures | HomeChartEmpty {
  const countsSavings = !choice.leftOut.includes("savings");
  const start = monthOf(data.today);
  const months: Array<InAndOutMonth> = [];
  let saved = 0;
  for (let ahead = 0; ahead < Math.max(1, choice.months ?? 1); ahead++) {
    const month = addBudgetMonths(start, ahead);
    const lines = budgetLinesInMonth(data.budgetRows, month);
    if (ahead > 0 && lines.length === 0) {
      // Every line has ended by then.
      months.push({ month, moneyIn: 0, moneyOut: 0, leftOver: 0 });
      continue;
    }
    const totals = selectBudgetTotals(lines);
    if (!isFigureKnown(totals)) {
      return emptyChart("budget");
    }
    const { income, outgoings, savings, hasIncome } = totals.value;
    if (!hasIncome && ahead === 0) {
      return emptyChart("income");
    }
    if (ahead === 0) {
      saved = savings;
    }
    const moneyOut = roundPennies(outgoings + (countsSavings ? savings : 0));
    months.push({ month, moneyIn: income, moneyOut, leftOver: roundPennies(income - moneyOut) });
  }
  return {
    kind: "inAndOut",
    parts: [{ key: "savings", name: null, amount: saved, owed: false }],
    months,
    firstChange: months.find(({ leftOver }) => leftOver !== months[0]?.leftOver) ?? null,
    countsSavings,
  };
}
