import {
  addBudgetMonths,
  budgetAmountInMonth,
  budgetChangeInMonth,
  sortedAmountChanges,
} from "./budget-dates.js";
import type { BudgetAmountChange, BudgetLineDates, BudgetMonth } from "./budget-dates.js";
import { MAX_PLAN_CHANGES } from "./plan-change.js";
import type {
  PlanAddedLine,
  PlanAmountChange,
  PlanChange,
  PlanFrequency,
  PlanLineRef,
  PlanStop,
} from "./plan-change.js";

/** The parts of a budget line a change reads. */
export interface PlanBudgetLine extends BudgetLineDates {
  id: string;
  name: string;
  category: string;
  amount: number;
  frequency: string;
  dueMonths?: ReadonlyArray<number> | null;
  isIncome: boolean;
  isEssential: boolean;
  linked?: string;
  linkedRowId?: string;
  /** A cost paid once, in `endMonth`. `startMonth` is only when setting aside for it starts. */
  oneOff?: boolean | null;
}

/** `lineGone`: the line is no longer in the budget. `outside`: it does not run in those months. */
export type PlanChangeStatus = "counted" | "lineGone" | "outside";

export function planLineFor<T extends PlanBudgetLine>(
  lines: ReadonlyArray<T>,
  ref: PlanLineRef,
): T | undefined {
  return lines.find((line) =>
    ref.link === undefined
      ? line.id === ref.entryId || line.linkedRowId === ref.entryId
      : line.linked === ref.link,
  );
}

/** How a plan names a line, or null for one a plan added itself. */
export function planLineRef(line: PlanBudgetLine): PlanLineRef | null {
  if (line.linked === "take_home" || line.linked === "housing") {
    return { link: line.linked };
  }
  if (line.id.startsWith(PLAN_LINE_PREFIX)) {
    return null;
  }
  return { entryId: line.linkedRowId ?? line.id };
}

const PLAN_LINE_PREFIX = "plan:";
const TIMES_A_YEAR: Record<PlanFrequency, number> = { monthly: 12, annual: 1, weekly: 52 };
const timesAYear = (frequency: string): number =>
  frequency === "weekly" || frequency === "annual" ? TIMES_A_YEAR[frequency] : TIMES_A_YEAR.monthly;

export const pence = (n: number): number => Math.round(n * 100) / 100;

function newAmount(change: PlanAmountChange | PlanStop, line: PlanBudgetLine, own: number): number {
  if (change.kind === "stop") {
    return 0;
  }
  if ("percent" in change.to) {
    return pence(own * (1 + change.to.percent / 100));
  }
  return (change.to.amount * timesAYear(change.to.frequency)) / timesAYear(line.frequency);
}

function amountFrom(
  month: BudgetMonth,
  amount: number,
  everyMonth: boolean | undefined,
): BudgetAmountChange {
  return everyMonth ? { month, amount, everyMonth } : { month, amount };
}

function countsEveryMonth(
  change: PlanAmountChange | PlanStop,
  line: PlanBudgetLine,
  own: BudgetAmountChange | undefined,
): boolean | undefined {
  if (change.kind === "stop") {
    return false;
  }
  return "percent" in change.to
    ? own?.everyMonth
    : change.to.frequency !== "annual" && (line.dueMonths ?? []).length > 0;
}

/** The dates and amount of a line with one change made to it. An amount moved to another frequency is not rounded to pence. */
export function changedPlanLine<T extends PlanBudgetLine>(
  line: T,
  change: PlanAmountChange | PlanStop,
): T | null {
  if (line.oneOff) {
    return change.kind === "stop"
      ? null
      : { ...line, amount: newAmount(change, line, line.amount) };
  }
  const start = line.startMonth ?? null;
  const end = line.endMonth ?? null;
  const from = start !== null && change.fromMonth < start ? start : change.fromMonth;
  const last = change.toMonth;

  if (change.kind === "stop" && last === null) {
    return from === start
      ? null
      : {
          ...line,
          endMonth: addBudgetMonths(from, -1),
          amountChanges: (line.amountChanges ?? []).filter(({ month }) => month < from),
        };
  }

  const own = sortedAmountChanges(line.amountChanges ?? []);
  const inside = (month: BudgetMonth): boolean => month > from && (last === null || month <= last);
  const amountChanges = own.filter(({ month }) => month < from);
  const first = newAmount(change, line, budgetAmountInMonth(line, from));
  const everyMonth = countsEveryMonth(change, line, budgetChangeInMonth(line, from));
  if (from !== start || everyMonth) {
    amountChanges.push(amountFrom(from, first, everyMonth));
  }
  if (change.kind === "amount" && "percent" in change.to) {
    for (const { month, amount, everyMonth: spread } of own) {
      if (inside(month)) {
        amountChanges.push(amountFrom(month, newAmount(change, line, amount), spread));
      }
    }
  }
  if (last !== null) {
    const after = addBudgetMonths(last, 1);
    if (end === null || after <= end) {
      const back = budgetChangeInMonth(line, after);
      amountChanges.push(amountFrom(after, back?.amount ?? line.amount, back?.everyMonth));
    }
    amountChanges.push(...own.filter(({ month }) => month > after));
  }
  return { ...line, amount: from === start ? first : line.amount, amountChanges };
}

function changeStatus(
  line: PlanBudgetLine | undefined,
  change: PlanAmountChange | PlanStop,
): PlanChangeStatus {
  if (!line) {
    return "lineGone";
  }
  const firstMonth = line.oneOff ? line.endMonth : line.startMonth;
  const startsAfter = firstMonth && change.toMonth !== null && change.toMonth < firstMonth;
  const endedBefore = line.endMonth && change.fromMonth > line.endMonth;
  return startsAfter || endedBefore ? "outside" : "counted";
}

/** A line a plan added, as the budget's own lines are held. */
export type PlanNewLine = Omit<PlanAddedLine, "kind">;

export interface PlanLines<T> {
  lines: Array<T | PlanNewLine>;
  /** What became of each change, by its id. Only a `counted` one moves a figure. */
  status: ReadonlyMap<string, PlanChangeStatus>;
}

/** The budget's lines with a plan's changes, in the order they were typed. */
export function withPlanChanges<T extends PlanBudgetLine>(
  lines: ReadonlyArray<T>,
  changes: ReadonlyArray<PlanChange>,
): PlanLines<T> {
  let result: Array<T | PlanNewLine> = [...lines];
  const status = new Map<string, PlanChangeStatus>();
  for (const change of changes) {
    if (change.kind === "add") {
      const { id, kind: _kind, ...line } = change;
      result.push({ ...line, id: `${PLAN_LINE_PREFIX}${id}` });
      status.set(id, "counted");
      continue;
    }
    const target = planLineFor(result, change.line);
    const inBudget = target ?? planLineFor(lines, change.line);
    const outcome = target ? changeStatus(target, change) : inBudget ? "outside" : "lineGone";
    status.set(change.id, outcome);
    if (target && outcome === "counted") {
      result = result.flatMap((line) =>
        line === target ? (changedPlanLine(target, change) ?? []) : [line],
      );
    }
  }
  return { lines: result, status };
}

/** Whether these changes still fit in the plan. */
export function planHasRoomFor(
  changes: ReadonlyArray<PlanChange>,
  more: ReadonlyArray<PlanChange>,
): boolean {
  return changes.length + more.length <= MAX_PLAN_CHANGES;
}
