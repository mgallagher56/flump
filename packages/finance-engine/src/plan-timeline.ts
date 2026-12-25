import type { BudgetMonth } from "./budget-dates.js";
import { planChangeMonths, planChangeMonthsValid } from "./plan-change.js";
import type { PlanChange } from "./plan-change.js";

/** How many calendar years after this one have a heading of their own. */
export const NEXT_YEARS_AHEAD = 4;

export const NEXT_YEARS_KINDS = [
  "lineStarts",
  "lineEnds",
  "lineOneMonth",
  "yearlyBill",
  "oneOffCost",
  "oneOffIn",
  "fixedRateEnds",
  "goalReached",
  "accountGoalReached",
  "debtPaidOff",
  "mortgagePaidOff",
  "planStarts",
  "planEnds",
  "planOneMonth",
  "planChanges",
  "planChangeEnds",
  "planStops",
  "planPaused",
  "planPauseEnds",
] as const;
export type NextYearsKind = (typeof NEXT_YEARS_KINDS)[number];

/** A month in the list. It never holds an amount. */
export interface NextYearsRow {
  kind: NextYearsKind;
  month: BudgetMonth;
  /** The line, goal or account; the account for `accountGoalReached`, whose goal has no name. */
  name: string;
  basis: "saved" | "estimate" | "plan";
  link: { entryId: string } | { accountId: string; goalId?: string } | { changeId: string };
}

export type NextYearsNote =
  | "goals"
  | "debts"
  | "promoRevertAssumed"
  | "minimumEstimated"
  | "mortgage"
  | "yearlyBills"
  | "later"
  | "plan";

/** The person's own months, from `nextYearsFacts`. */
export interface NextYearsFacts {
  thisMonth: BudgetMonth;
  /** Saved rows then estimates, each kind in its page's order. */
  rows: ReadonlyArray<NextYearsRow>;
  /** What the card and loan months assume beyond the saved figures. */
  debtNotes: ReadonlyArray<"promoRevertAssumed" | "minimumEstimated">;
}

export interface NextYears {
  /** The last year with its own heading; anything after it is in `later`. */
  lastYear: number;
  years: Array<{ year: number; rows: Array<NextYearsRow> }>;
  later: Array<NextYearsRow>;
  notes: Array<NextYearsNote>;
}

const AREA_KINDS = {
  savingsGoals: ["goalReached", "accountGoalReached"],
  debt: ["debtPaidOff"],
  mortgage: ["fixedRateEnds", "mortgagePaidOff"],
} as const satisfies Record<string, ReadonlyArray<NextYearsKind>>;

export type NextYearsArea = keyof typeof AREA_KINDS;
export const NEXT_YEARS_AREAS = [
  "savingsGoals",
  "debt",
  "mortgage",
] as const satisfies Array<NextYearsArea>;

export interface NextYearsChoice {
  planChanges?: ReadonlyArray<PlanChange>;
  /** Areas closed to the person: their rows are left out. */
  closed?: ReadonlyArray<NextYearsArea>;
}

const PLAN_KINDS = {
  add: { from: "planStarts", to: "planEnds" },
  amount: { from: "planChanges", to: "planChangeEnds" },
  stop: { from: "planPaused", to: "planPauseEnds" },
} as const;

function planRows(change: PlanChange): Array<NextYearsRow> {
  if (!planChangeMonthsValid(change)) {
    return [];
  }
  const { from, to } = planChangeMonths(change);
  const row = (kind: NextYearsKind, month: BudgetMonth): NextYearsRow => ({
    kind,
    month,
    name: change.kind === "add" ? change.name : change.lineName,
    basis: "plan",
    link: { changeId: change.id },
  });
  if (to === null) {
    return [row(change.kind === "stop" ? "planStops" : PLAN_KINDS[change.kind].from, from)];
  }
  if (change.kind === "add" && from === to) {
    return [row("planOneMonth", from)];
  }
  return [row(PLAN_KINDS[change.kind].from, from), row(PLAN_KINDS[change.kind].to, to)];
}

const yearOf = (row: NextYearsRow) => Number(row.month.slice(0, 4));

function notesFor(
  rows: ReadonlyArray<NextYearsRow>,
  debtNotes: NextYearsFacts["debtNotes"],
  hasLater: boolean,
): Array<NextYearsNote> {
  const has = (...kinds: Array<NextYearsKind>) => rows.some(({ kind }) => kinds.includes(kind));
  const notes: Array<NextYearsNote> = [];
  if (has("goalReached", "accountGoalReached")) {
    notes.push("goals");
  }
  if (has("debtPaidOff")) {
    notes.push("debts", ...debtNotes);
  }
  if (has("mortgagePaidOff")) {
    notes.push("mortgage");
  }
  if (has("yearlyBill")) {
    notes.push("yearlyBills");
  }
  if (hasLater) {
    notes.push("later");
  }
  if (rows.some(({ basis }) => basis === "plan")) {
    notes.push("plan");
  }
  return notes;
}

/** The list in date order: saved rows, estimates, then the picked plan's rows in each month. */
export function selectNextFewYears(
  facts: NextYearsFacts,
  { planChanges = [], closed = [] }: NextYearsChoice = {},
): NextYears {
  const hidden = new Set<NextYearsKind>(closed.flatMap((area) => AREA_KINDS[area]));
  const { thisMonth } = facts;
  const thisYear = Number(thisMonth.slice(0, 4));
  const lastYear = thisYear + NEXT_YEARS_AHEAD;
  const rows = [...facts.rows, ...planChanges.flatMap(planRows)]
    .filter(({ kind, month }) => month >= thisMonth && !hidden.has(kind))
    .sort((a, b) => a.month.localeCompare(b.month));
  const later = rows.filter((row) => yearOf(row) > lastYear);
  return {
    lastYear,
    years: Array.from({ length: NEXT_YEARS_AHEAD + 1 }, (_, step) => thisYear + step).flatMap(
      (year) => {
        const inYear = rows.filter((row) => yearOf(row) === year);
        return inYear.length > 0 ? [{ year, rows: inYear }] : [];
      },
    ),
    later,
    notes: notesFor(rows, facts.debtNotes, later.length > 0),
  };
}
