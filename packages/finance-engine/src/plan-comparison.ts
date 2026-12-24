import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { BreathingRoomChoices } from "./breathing-room-choices.js";
import { addBudgetMonths, budgetLinesInMonth } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { isFigureKnown } from "./picture/figure.js";
import type { MissingKey } from "./picture/input.js";
import { monthsOfCoverFor, selectMonthsOfCover } from "./picture/selectors/months-of-cover.js";
import { savingsAccounts } from "./picture/selectors/savings-totals.js";
import type { PlanChange } from "./plan-change.js";
import { withPlanChanges } from "./plan-changes.js";
import type { PlanChangeStatus } from "./plan-changes.js";
import type { PortfolioSnapshot } from "./portfolio.js";
import { selectYearPlan, YEAR_PLAN_MONTHS } from "./year-plan.js";
import type { YearPlan, YearPlanFacts, YearPlanMonth } from "./year-plan.js";

const pence = (n: number): number => Math.round(n * 100) / 100;

export interface PlanBalanceMonth {
  month: BudgetMonth;
  /** Estimated savings at the end of the month. Never below £0. */
  balance: number;
  /** What the month would need beyond the savings in Flump. */
  beyond: number;
}

/** The savings balance month by month. */
export function planBalanceMonths(
  months: ReadonlyArray<YearPlanMonth>,
  savings: number | null,
): Array<PlanBalanceMonth> | null {
  if (savings === null) {
    return null;
  }
  let balance = Math.max(0, savings);
  const result: Array<PlanBalanceMonth> = [];
  for (const { month, timing, figures, short } of months) {
    const needed = short ? short.needed : 0;
    if (!isFigureKnown(figures) || needed === null) {
      return null;
    }
    const after = pence(balance + (timing === "ahead" ? figures.value.saved : 0) - needed);
    balance = Math.max(0, after);
    result.push({ month, balance, beyond: Math.max(0, pence(-after)) });
  }
  return result;
}

export interface PlanBalance {
  lowest: number;
  /** The first month the balance is at its lowest. */
  lowestMonth: BudgetMonth;
  end: number;
  endMonth: BudgetMonth;
  /** What the short months need beyond the savings in Flump, added up. */
  beyond: number;
}

function balanceOver(months: ReadonlyArray<PlanBalanceMonth>): PlanBalance | null {
  const [first, ...rest] = months;
  if (!first) {
    return null;
  }
  const lowest = rest.reduce((low, next) => (next.balance < low.balance ? next : low), first);
  const last = rest.at(-1) ?? first;
  return {
    lowest: lowest.balance,
    lowestMonth: lowest.month,
    end: last.balance,
    endMonth: last.month,
    beyond: pence(months.reduce((sum, { beyond }) => sum + beyond, 0)),
  };
}

/** How far the savings in Flump cover the short months. */
export type PlanCover =
  | { kind: "none" }
  | { kind: "all" }
  | {
      kind: "part";
      covered: number;
      lastCovered: BudgetMonth | null;
      firstUncovered: BudgetMonth;
      beyond: number;
    };

function coverOf(
  months: ReadonlyArray<YearPlanMonth>,
  balances: ReadonlyArray<PlanBalanceMonth>,
): PlanCover {
  const short = months.flatMap((m) => (m.short ? [m.month] : []));
  if (short.length === 0) {
    return { kind: "none" };
  }
  const firstUncovered = balances.find(({ beyond }) => beyond > 0)?.month;
  if (firstUncovered === undefined) {
    return { kind: "all" };
  }
  const covered = short.filter((month) => month < firstUncovered);
  return {
    kind: "part",
    covered: covered.length,
    lastCovered: covered.at(-1) ?? null,
    firstUncovered,
    beyond: pence(balances.reduce((sum, { beyond }) => sum + beyond, 0)),
  };
}

/** One side of the comparison over 12 months. */
export interface PlanSide {
  /** Null when the budget has no money in at all. */
  leftOver: number | null;
  shortMonths: number;
  /** The savings lines from next month to the end of the 12 months. */
  setAside: number;
  /** Null when the person has no savings account in Flump. */
  balance: PlanBalance | null;
  cover: PlanCover | null;
}

export interface PlanSides<T> {
  yours: T;
  withPlan: T;
}

export interface PlanPeriod {
  from: BudgetMonth;
  to: BudgetMonth;
  /** Null when a saved figure one side needs is not set: `missing` names it. */
  sides: PlanSides<PlanSide> | null;
  months: Array<{ month: BudgetMonth } & PlanSides<YearPlanMonth>>;
}

export interface PlanComparison {
  /** The next 12 months, then the 12 after. */
  periods: [PlanPeriod, PlanPeriod];
  /** Saved figures that are not set, so no result can be shown. Empty when all are known. */
  missing: Array<MissingKey>;
  /** What became of each change, by its id. */
  status: ReadonlyMap<string, PlanChangeStatus>;
}

function sideOf(
  { totals, ending, shortMonths, months }: YearPlan,
  balances: ReadonlyArray<PlanBalanceMonth> | null,
): PlanSide | null {
  if (!isFigureKnown(totals) || (ending && !isFigureKnown(ending))) {
    return null;
  }
  return {
    leftOver: totals.value.leftOver,
    shortMonths,
    setAside: ending ? ending.value.setAside : 0,
    balance: balances && balanceOver(balances),
    cover: balances && coverOf(months, balances),
  };
}

/** The person's figures and the same with the plan's changes, over 24 months from this one. */
export function comparePlan(
  facts: YearPlanFacts,
  changes: ReadonlyArray<PlanChange>,
): PlanComparison {
  const { lines, savings, thisMonth } = facts;
  const changed = withPlanChanges(lines, changes);
  const planLinesOrOneAtZero =
    changed.lines.length === 0 ? lines.map((line) => ({ ...line, amount: 0 })) : changed.lines;
  const yearOf = (rows: ReadonlyArray<BudgetEntryItem>, start: number, hasIncome?: boolean) =>
    selectYearPlan({
      lines: rows,
      fromMonth: addBudgetMonths(thisMonth, start),
      thisMonth,
      savings,
      hasIncome,
    });
  const findsIncome = (rows: ReadonlyArray<BudgetEntryItem>) =>
    [0, YEAR_PLAN_MONTHS].some((start) => yearOf(rows, start).hasIncome);
  const run = (rows: ReadonlyArray<BudgetEntryItem>, hasIncome: boolean) => {
    const first = yearOf(rows, 0, hasIncome);
    const second = yearOf(rows, YEAR_PLAN_MONTHS, hasIncome);
    const months = [...first.months, ...second.months];
    return { years: { first, second }, months, balances: planBalanceMonths(months, savings) };
  };
  const hasIncome = findsIncome(lines);
  const yours = run(lines, hasIncome);
  const withPlan = run(planLinesOrOneAtZero, hasIncome || findsIncome(planLinesOrOneAtZero));

  const period = (year: "first" | "second"): PlanPeriod => {
    const start = year === "first" ? 0 : YEAR_PLAN_MONTHS;
    const end = start + YEAR_PLAN_MONTHS;
    const part = ({ years, balances }: ReturnType<typeof run>) =>
      sideOf(years[year], balances?.slice(start, end) ?? null);
    const sides = { yours: part(yours), withPlan: part(withPlan) };
    return {
      from: addBudgetMonths(thisMonth, start),
      to: addBudgetMonths(thisMonth, end - 1),
      sides:
        sides.yours && sides.withPlan ? { yours: sides.yours, withPlan: sides.withPlan } : null,
      months: yours.months.slice(start, end).flatMap((month, i) => {
        const other = withPlan.months[start + i];
        return other ? [{ month: month.month, yours: month, withPlan: other }] : [];
      }),
    };
  };
  const missing = [...yours.months, ...withPlan.months].flatMap((m) =>
    isFigureKnown(m.figures) ? [] : m.figures.missing,
  );
  return {
    periods: [period("first"), period("second")],
    missing: [...new Set(missing)],
    status: changed.status,
  };
}

function drawnOnShare(
  snapshot: PortfolioSnapshot,
  savings: number,
  choices: BreathingRoomChoices | undefined,
): number {
  const excluded = new Set(choices?.excludedAccountIds);
  const leftOut = savingsAccounts(snapshot)
    .filter(({ id }) => excluded.has(id))
    .reduce((sum, { nominalBalance }) => sum + Math.max(0, nominalBalance), 0);
  return savings > 0 ? Math.max(0, savings - leftOut) / savings : 1;
}

/** Savings rise and fall evenly, and a line that runs in the last month alone is left out. */
export function planBreathingRoom(
  facts: YearPlanFacts,
  changes: ReadonlyArray<PlanChange>,
  period: PlanPeriod,
  snapshot: PortfolioSnapshot,
  choices?: BreathingRoomChoices,
): PlanSides<number | null> {
  const { savings } = facts;
  const months = (lines: ReadonlyArray<BudgetEntryItem>, side: PlanSide | undefined) => {
    if (savings === null || !side?.balance) {
      return null;
    }
    const monthly = budgetLinesInMonth(lines, period.to).filter(
      ({ startMonth, endMonth }) => startMonth !== period.to || endMonth !== period.to,
    );
    const cover = selectMonthsOfCover(monthly, snapshot, choices);
    if (!isFigureKnown(cover)) {
      return null;
    }
    const { coveredByIncome, liquidCash, monthlyFromSavings } = cover.value;
    return coveredByIncome
      ? cover.value.months
      : monthsOfCoverFor(
          liquidCash + (side.balance.end - savings) * drawnOnShare(snapshot, savings, choices),
          monthlyFromSavings,
        );
  };
  return {
    yours: months(facts.lines, period.sides?.yours),
    withPlan: months(withPlanChanges(facts.lines, changes).lines, period.sides?.withPlan),
  };
}
