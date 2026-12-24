import type { BudgetEntryItem } from "./ai-context-pack.js";
import { addBudgetMonths, budgetLinesInMonth } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { budgetFiguresFromRows } from "./budget-page.js";
import type { BudgetPageRows } from "./budget-page.js";
import { figureKnown, figureUnknown, isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import type { MissingKey } from "./picture/input.js";
import {
  budgetRowLanding,
  budgetRowMonthly,
  SAVINGS_CATEGORY,
  selectBudgetTotals,
} from "./picture/selectors/budget-totals.js";
import { selectSavingsTotals } from "./picture/selectors/savings-totals.js";

/** How many months a year plan shows. */
export const YEAR_PLAN_MONTHS = 12;

/** Yearly and one-off lines in the month they land, or as the monthly share Budget counts. */
export type YearPlanBills = "landing" | "spread";

export type YearPlanLineKind = "in" | "out" | "saved";

/** One budget line's amount, in a month or over the whole plan, at the person's share. */
export interface YearPlanLine {
  id: string;
  name: string;
  category: string;
  kind: YearPlanLineKind;
  amount: number;
  /** Where the line starts after the plan's first month, or ends before its last. */
  startMonth?: BudgetMonth;
  endMonth?: BudgetMonth;
  oneOff?: true;
}

export interface YearPlanFigures {
  income: number;
  goingOut: number;
  saved: number;
  /** Negative when more goes out than comes in. Null when the budget has no money in at all. */
  leftOver: number | null;
}

/** A month where more goes out than comes in, and where the difference comes from. */
export interface YearPlanShortMonth {
  amount: number;
  /** From what earlier months in the plan leave. Null when an earlier month is not known. */
  fromEarlierMonths: number | null;
  /** What it needs beyond that. */
  needed: number | null;
  /** `needed`, split by what today's savings cover. Null when savings are not known. */
  fromSavings: number | null;
  beyondSavings: number | null;
}

export interface YearPlanMonth {
  month: BudgetMonth;
  /** A past month is worked out from today's budget: Flump keeps no budget history. */
  timing: "past" | "current" | "ahead";
  figures: Figure<YearPlanFigures>;
  lines: Array<YearPlanLine>;
  short: YearPlanShortMonth | null;
  /** Left over kept so far, once this month has drawn on it. Null when past or not known. */
  kept: number | null;
}

/** Where the year could end: from next month to the plan's last month. */
export interface YearPlanEnding {
  from: BudgetMonth;
  to: BudgetMonth;
  setAside: number;
  leftOver: number | null;
  /** What short months need beyond what earlier months leave, this month included. */
  needed: number | null;
}

export interface YearPlan {
  bills: YearPlanBills;
  /** False: left over is not known, and no month counts as short. */
  hasIncome: boolean;
  months: Array<YearPlanMonth>;
  /** The months added up, each rounded to the penny first. */
  totals: Figure<YearPlanFigures>;
  /** Each line's total over the plan, in budget order. Empty when the totals are not known. */
  lines: Array<YearPlanLine>;
  shortMonths: number;
  /** Null when the plan has no month after this one. */
  ending: Figure<YearPlanEnding> | null;
}

export interface YearPlanInput {
  /** Every line whatever its dates, links settled (`LinkedBudgetRows.everyMonth`). */
  lines: ReadonlyArray<BudgetEntryItem>;
  fromMonth: BudgetMonth;
  months?: number;
  thisMonth: BudgetMonth;
  /** The Savings page total (`selectSavingsTotals`), as it is today. Null when it is not known. */
  savings: number | null;
  bills?: YearPlanBills;
  /** Whether the budget has money in at all. Worked out from the lines when left out. */
  hasIncome?: boolean;
}

/** What a year plan reads from the saved rows. */
export type YearPlanFacts = Pick<YearPlanInput, "lines" | "savings" | "thisMonth">;

/** Those facts, with no savings figure where the person has no savings account. */
export function yearPlanFactsFromRows(rows: BudgetPageRows): YearPlanFacts {
  const { snapshot, month, figures } = budgetFiguresFromRows(rows);
  const savings = selectSavingsTotals(snapshot);
  return {
    lines: figures.linked.everyMonth,
    savings: savings.accountCount > 0 ? savings.balance : null,
    thisMonth: month,
  };
}

/**
 * The first month of the plan: this month for the next 12 months, or the latest start of the
 * person's own year. `yearsAhead` moves on by whole years.
 */
export function yearPlanFromMonth(
  startMonth: number | null,
  thisMonth: BudgetMonth,
  yearsAhead = 0,
): BudgetMonth {
  const back = startMonth === null ? 0 : (Number(thisMonth.slice(5, 7)) - startMonth + 12) % 12;
  return addBudgetMonths(thisMonth, yearsAhead * 12 - back);
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

const sumOf = (values: ReadonlyArray<number>): number =>
  round2(values.reduce((sum, value) => sum + value, 0));

/** The sum, or null when any part is not known. */
function sumKnown(values: ReadonlyArray<number | null>): number | null {
  const known = values.filter((value) => value !== null);
  return known.length === values.length ? sumOf(known) : null;
}

function lineKind(row: BudgetEntryItem): YearPlanLineKind {
  if (row.isIncome) {
    return "in";
  }
  return row.category === SAVINGS_CATEGORY ? "saved" : "out";
}

function planLine(
  row: BudgetEntryItem,
  amount: number,
  fromMonth: BudgetMonth,
  toMonth: BudgetMonth,
): YearPlanLine {
  const { startMonth, endMonth } = row;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    kind: lineKind(row),
    amount,
    ...(startMonth && startMonth > fromMonth && startMonth <= toMonth ? { startMonth } : {}),
    ...(endMonth && endMonth >= fromMonth && endMonth < toMonth ? { endMonth } : {}),
    ...(row.oneOff ? { oneOff: true } : {}),
  };
}

/** The line as a plain monthly one of the person's own, at what it pays in the month. */
function landedRow(row: BudgetEntryItem, month: BudgetMonth): BudgetEntryItem {
  const { dueMonths: _due, oneOff: _once, ...line } = row;
  return {
    ...line,
    amount: budgetRowLanding(row, month),
    frequency: "monthly",
    ownership: "sole",
    sharePercent: null,
  };
}

function monthFigures(rows: ReadonlyArray<BudgetEntryItem>, hasIncome: boolean) {
  // No line runs in this month: a known £0, not a budget that was never started.
  if (rows.length === 0) {
    return figureKnown<YearPlanFigures>({
      income: 0,
      goingOut: 0,
      saved: 0,
      leftOver: hasIncome ? 0 : null,
    });
  }
  const totals = selectBudgetTotals(rows);
  if (!isFigureKnown(totals)) {
    return totals;
  }
  const { income, outgoings, savings, surplus } = totals.value;
  return figureKnown<YearPlanFigures>({
    income,
    goingOut: outgoings,
    saved: savings,
    leftOver: hasIncome ? surplus : null,
  });
}

function missingFrom(figures: ReadonlyArray<Figure<unknown>>): Array<MissingKey> {
  return [...new Set(figures.flatMap((f) => (isFigureKnown(f) ? [] : f.missing)))];
}

function addFigures(figures: ReadonlyArray<Figure<YearPlanFigures>>): Figure<YearPlanFigures> {
  const missing = missingFrom(figures);
  if (missing.length > 0) {
    return figureUnknown(missing, "not-set");
  }
  const known = figures.flatMap((f) => (isFigureKnown(f) ? [f.value] : []));
  return figureKnown({
    income: sumOf(known.map((f) => f.income)),
    goingOut: sumOf(known.map((f) => f.goingOut)),
    saved: sumOf(known.map((f) => f.saved)),
    leftOver: sumKnown(known.map((f) => f.leftOver)),
  });
}

/** Each line's total over the months, in the order the budget lists them. */
function addLines(
  rows: ReadonlyArray<BudgetEntryItem>,
  months: ReadonlyArray<YearPlanMonth>,
): Array<YearPlanLine> {
  const totals = new Map<string, YearPlanLine>();
  for (const line of months.flatMap((m) => m.lines)) {
    const soFar = totals.get(line.id)?.amount ?? 0;
    totals.set(line.id, { ...line, amount: round2(soFar + line.amount) });
  }
  return rows.flatMap((row) => totals.get(row.id) ?? []);
}

/**
 * Twelve months of the budget side by side (year plan, owner, 22 December 2026). The one place the
 * months are worked out: the year plan, money in and out and what-if plans all read it.
 *
 * Each month's totals come from `selectBudgetTotals`, so with bills spread they are Budget's own.
 * A linked line counts at today's figure in every month. A month with a line that is not set is
 * not known, and neither is any total that would count it.
 *
 * A short month draws first on what earlier months in the plan leave, then on today's savings.
 * Months already gone take no part in that, or in where the year could end.
 */
export function selectYearPlan(input: YearPlanInput): YearPlan {
  const { lines: rows, fromMonth, thisMonth, bills = "landing" } = input;
  const months = Array.from({ length: input.months ?? YEAR_PLAN_MONTHS }, (_, i) =>
    addBudgetMonths(fromMonth, i),
  );
  const toMonth = months.at(-1) ?? fromMonth;

  if (rows.length === 0) {
    const none = figureUnknown<never>(["budget"], "not-set");
    return {
      bills,
      hasIncome: input.hasIncome ?? false,
      months: months.map((month) => ({
        month,
        timing: timingOf(month, thisMonth),
        figures: none,
        lines: [],
        short: null,
        kept: null,
      })),
      totals: none,
      lines: [],
      shortMonths: 0,
      ending: toMonth > thisMonth ? none : null,
    };
  }

  const counted = months.map((month) => {
    const running = budgetLinesInMonth(rows, month);
    return {
      month,
      running,
      rows: bills === "spread" ? running : running.map((row) => landedRow(row, month)),
    };
  });
  const hasIncome =
    input.hasIncome ??
    counted.some((m) => m.rows.some((row) => row.isIncome && budgetRowMonthly(row) > 0));

  let kept: number | null = 0;
  let savingsLeft = input.savings === null ? null : Math.max(0, input.savings);
  const planned = counted.map((m): YearPlanMonth => {
    const figures = monthFigures(m.rows, hasIncome);
    const timing = timingOf(m.month, thisMonth);
    const month: YearPlanMonth = {
      month: m.month,
      timing,
      figures,
      lines: isFigureKnown(figures)
        ? m.running.flatMap((row, i) => {
            const amount = round2(budgetRowMonthly(m.rows[i] ?? row));
            return amount === 0 ? [] : [planLine(row, amount, fromMonth, toMonth)];
          })
        : [],
      short: null,
      kept: null,
    };
    if (timing === "past") {
      return month;
    }
    const leftOver: number | null = isFigureKnown(figures) ? figures.value.leftOver : null;
    if (leftOver === null) {
      kept = null;
      return month;
    }
    if (leftOver >= 0) {
      kept = kept === null ? null : round2(kept + leftOver);
      return { ...month, kept };
    }
    const amount = -leftOver;
    const fromEarlierMonths: number | null = kept === null ? null : Math.min(kept, amount);
    const needed = fromEarlierMonths === null ? null : round2(amount - fromEarlierMonths);
    const fromSavings =
      needed === null || savingsLeft === null ? null : Math.min(savingsLeft, needed);
    if (kept !== null && fromEarlierMonths !== null) {
      kept = round2(kept - fromEarlierMonths);
    }
    if (savingsLeft !== null && fromSavings !== null) {
      savingsLeft = round2(savingsLeft - fromSavings);
    }
    return {
      ...month,
      kept,
      short: {
        amount,
        fromEarlierMonths,
        needed,
        fromSavings,
        beyondSavings:
          needed === null || fromSavings === null ? null : round2(needed - fromSavings),
      },
    };
  });

  const totals = addFigures(planned.map((m) => m.figures));
  return {
    bills,
    hasIncome,
    months: planned,
    totals,
    lines: isFigureKnown(totals) ? addLines(rows, planned) : [],
    shortMonths: planned.filter((m) => m.short !== null).length,
    ending: endingOf(planned),
  };
}

function timingOf(month: BudgetMonth, thisMonth: BudgetMonth): YearPlanMonth["timing"] {
  if (month === thisMonth) {
    return "current";
  }
  return month < thisMonth ? "past" : "ahead";
}

function endingOf(months: ReadonlyArray<YearPlanMonth>): Figure<YearPlanEnding> | null {
  const ahead = months.filter((m) => m.timing === "ahead");
  const first = ahead[0];
  const last = ahead.at(-1);
  if (!first || !last) {
    return null;
  }
  const figures = addFigures(ahead.map((m) => m.figures));
  return isFigureKnown(figures)
    ? figureKnown({
        from: first.month,
        to: last.month,
        setAside: figures.value.saved,
        leftOver: figures.value.leftOver,
        needed: sumKnown(months.map((m) => (m.short ? m.short.needed : 0))),
      })
    : figures;
}
