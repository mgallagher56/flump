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
  /** A yearly bill or one-off counted in full in this month. Never on a year's line. */
  lands?: true;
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
  /** From what the months before it leave, this month on. Null when one of them is not known. */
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
  /** Each line over the year, rounded once: a yearly bill is what the person typed. */
  totals: Figure<YearPlanFigures>;
  /** Each line's total over the plan, in budget order. Empty when the totals are not known. */
  lines: Array<YearPlanLine>;
  /** The names of the lines that leave a month not known. */
  notSet: Array<string>;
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

/** The first month of the plan: this month when no start is chosen, else the latest start. */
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
  const line: YearPlanLine = {
    id: row.id,
    name: row.name,
    category: row.category,
    kind: lineKind(row),
    amount,
  };
  if (startMonth && startMonth > fromMonth && startMonth <= toMonth) {
    line.startMonth = startMonth;
  }
  if (endMonth && endMonth >= fromMonth && endMonth < toMonth) {
    line.endMonth = endMonth;
  }
  if (row.oneOff) {
    line.oneOff = true;
  }
  return line;
}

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

interface CountedMonth {
  month: BudgetMonth;
  running: ReadonlyArray<BudgetEntryItem>;
  /** `running` as the plan counts it: in the month a bill lands, or its monthly share. */
  rows: ReadonlyArray<BudgetEntryItem>;
}

function addMonths(
  counted: ReadonlyArray<CountedMonth>,
  figures: ReadonlyArray<Figure<YearPlanFigures>>,
  hasIncome: boolean,
): Figure<YearPlanFigures> {
  const missing = missingFrom(figures);
  if (missing.length > 0) {
    return figureUnknown(missing, "not-set");
  }
  const rows = counted.flatMap((m) => m.rows);
  const total = (kind: YearPlanLineKind) =>
    sumOf(rows.flatMap((row) => (lineKind(row) === kind ? [budgetRowMonthly(row)] : [])));
  const [income, goingOut, saved] = [total("in"), total("out"), total("saved")];
  return figureKnown({
    income,
    goingOut,
    saved,
    leftOver: hasIncome ? round2(income - goingOut - saved) : null,
  });
}

function addLines(
  rows: ReadonlyArray<BudgetEntryItem>,
  counted: ReadonlyArray<CountedMonth>,
): Array<YearPlanLine> {
  const fromMonth = counted[0]?.month ?? "";
  const toMonth = counted.at(-1)?.month ?? "";
  return rows.flatMap((row) => {
    const amount = sumOf(
      counted.flatMap((m) => m.rows.filter(({ id }) => id === row.id).map(budgetRowMonthly)),
    );
    return amount === 0 ? [] : [planLine(row, amount, fromMonth, toMonth)];
  });
}

/** Twelve months of the budget side by side: the one place the months are worked out. */
export function selectYearPlan(input: YearPlanInput): YearPlan {
  const { lines: rows, fromMonth, thisMonth, bills = "landing" } = input;
  const toMonth = addBudgetMonths(fromMonth, (input.months ?? YEAR_PLAN_MONTHS) - 1);
  const months = monthsBetween(fromMonth, toMonth);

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
      notSet: [],
      shortMonths: 0,
      ending: toMonth > thisMonth ? none : null,
    };
  }

  // A later year follows on from this one: what is left over, and the savings already drawn on.
  const run = monthsBetween(fromMonth < thisMonth ? fromMonth : thisMonth, toMonth);
  const counted = run.map((month): CountedMonth => {
    const running = budgetLinesInMonth(rows, month);
    return {
      month,
      running,
      rows: bills === "spread" ? running : running.map((row) => landedRow(row, month)),
    };
  });
  const hasIncome =
    input.hasIncome ??
    [rows, ...counted.map((m) => m.rows)].some((lines) =>
      lines.some((row) => row.isIncome && budgetRowMonthly(row) > 0),
    );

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
            if (amount === 0) {
              return [];
            }
            const line = planLine(row, amount, fromMonth, toMonth);
            const lands = bills === "landing" && (row.oneOff || row.dueMonths?.length);
            return [lands ? { ...line, lands: true } : line];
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

  const shown = planned.filter((m) => m.month >= fromMonth);
  const shownRows = counted.filter((m) => m.month >= fromMonth);
  const add = (from: BudgetMonth) =>
    addMonths(
      shownRows.filter((m) => m.month >= from),
      shown.filter((m) => m.month >= from).map((m) => m.figures),
      hasIncome,
    );
  const totals = add(fromMonth);
  const nextMonth = shown.find((m) => m.timing === "ahead")?.month;
  return {
    bills,
    hasIncome,
    months: shown,
    totals,
    lines: isFigureKnown(totals) ? addLines(rows, shownRows) : [],
    notSet: [
      ...new Set(
        shownRows.flatMap((m) => m.running.filter((row) => row.notSet).map((row) => row.name)),
      ),
    ],
    shortMonths: shown.filter((m) => m.short !== null).length,
    ending: nextMonth ? endingOf(nextMonth, shown, add(nextMonth)) : null,
  };
}

const monthsBetween = (from: BudgetMonth, to: BudgetMonth): Array<BudgetMonth> => {
  const months = [from];
  for (let next = addBudgetMonths(from, 1); next <= to; next = addBudgetMonths(next, 1)) {
    months.push(next);
  }
  return months;
};

function timingOf(month: BudgetMonth, thisMonth: BudgetMonth): YearPlanMonth["timing"] {
  if (month === thisMonth) {
    return "current";
  }
  return month < thisMonth ? "past" : "ahead";
}

function neededIn({ timing, figures, short }: YearPlanMonth): number | null {
  if (short) {
    return short.needed;
  }
  return timing === "past" || (isFigureKnown(figures) && figures.value.leftOver !== null)
    ? 0
    : null;
}

function endingOf(
  from: BudgetMonth,
  months: ReadonlyArray<YearPlanMonth>,
  figures: Figure<YearPlanFigures>,
): Figure<YearPlanEnding> {
  return isFigureKnown(figures)
    ? figureKnown({
        from,
        to: months.at(-1)?.month ?? from,
        setAside: figures.value.saved,
        leftOver: figures.value.leftOver,
        needed: sumKnown(months.map(neededIn)),
      })
    : figures;
}
