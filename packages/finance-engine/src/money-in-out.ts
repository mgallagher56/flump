import { budgetListPosition, goingOutShare } from "./budget-page.js";
import type { GoingOutShare } from "./budget-page.js";
import { figureKnown, isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import type { YearPlan, YearPlanFigures, YearPlanLine } from "./year-plan.js";

/** One budget category over the year. */
export interface MoneyInOutGroup {
  category: string;
  total: number;
  /** Its share of going out. */
  share: GoingOutShare | null;
  /** Largest first. */
  lines: Array<YearPlanLine>;
}

/** The parts of the one bar, each from 0 to 1 of its whole. */
export type MoneyInOutBar =
  /** Going out, saved and left over as parts of money in. */
  | { kind: "parts"; goingOut: number; saved: number; leftOver: number }
  /** More goes out than comes in: money in and what goes out, each against the larger. */
  | { kind: "against"; income: number; out: number };

export interface MoneyInOut extends YearPlanFigures {
  incomeLines: Array<YearPlanLine>;
  groups: Array<MoneyInOutGroup>;
  savedLines: Array<YearPlanLine>;
  /** The largest line that goes out in the year. */
  largest: YearPlanLine | null;
  bar: MoneyInOutBar | null;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

const largestFirst = (lines: ReadonlyArray<YearPlanLine>): Array<YearPlanLine> =>
  [...lines].sort((a, b) => b.amount - a.amount);

function groupsOf(lines: ReadonlyArray<YearPlanLine>, goingOut: number): Array<MoneyInOutGroup> {
  const byCategory = new Map<string, Array<YearPlanLine>>();
  for (const line of largestFirst(lines)) {
    byCategory.set(line.category, [...(byCategory.get(line.category) ?? []), line]);
  }
  const groups = [...byCategory].map(([category, own]) => ({
    category,
    lines: own,
    total: round2(own.reduce((sum, line) => sum + line.amount, 0)),
  }));
  // Lines are rounded to the penny one by one and going out once a month, so the groups can miss
  // it by pennies. The largest takes the gap: what is on screen adds up.
  const gap = round2(goingOut - groups.reduce((sum, group) => sum + group.total, 0));
  const largest = [...groups].sort((a, b) => b.total - a.total)[0];
  return groups
    .map((group) => (group === largest ? { ...group, total: round2(group.total + gap) } : group))
    .sort(
      (a, b) =>
        budgetListPosition(a.category) - budgetListPosition(b.category) || b.total - a.total,
    )
    .map((group) => ({ ...group, share: goingOutShare(group.total, goingOut) }));
}

function barOf({ income, goingOut, saved, leftOver }: YearPlanFigures): MoneyInOutBar | null {
  // An amount typed below £0 has no length to draw.
  if (!(income > 0) || leftOver === null || goingOut < 0 || saved < 0) {
    return null;
  }
  if (leftOver < 0) {
    const out = goingOut + saved;
    return { kind: "against", income: income / out, out: 1 };
  }
  return {
    kind: "parts",
    goingOut: goingOut / income,
    saved: saved / income,
    leftOver: leftOver / income,
  };
}

/** The year plan as one set of totals: every figure is `selectYearPlan`'s months added up. */
export function selectMoneyInOut(plan: Pick<YearPlan, "totals" | "lines">): Figure<MoneyInOut> {
  if (!isFigureKnown(plan.totals)) {
    return plan.totals;
  }
  const totals = plan.totals.value;
  const of = (kind: YearPlanLine["kind"]) => plan.lines.filter((line) => line.kind === kind);
  const out = of("out");
  return figureKnown({
    ...totals,
    incomeLines: largestFirst(of("in")),
    groups: groupsOf(out, totals.goingOut),
    savedLines: largestFirst(of("saved")),
    largest: largestFirst(out).find((line) => line.amount > 0) ?? null,
    bar: barOf(totals),
  });
}
