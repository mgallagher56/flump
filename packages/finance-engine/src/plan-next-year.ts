import type { BudgetEntryItem } from "./ai-context-pack.js";
import {
  addBudgetMonths,
  budgetAmountInMonth,
  fitBudgetName,
  sortedAmountChanges,
} from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { isFigureKnown } from "./picture/figure.js";
import {
  budgetListPosition,
  budgetRowWhole,
  DEBT_CATEGORY,
  SAVINGS_CATEGORY,
} from "./picture/selectors/budget-totals.js";
import { MAX_PLAN_PERCENT } from "./plan-change.js";
import type { PlanChange, PlanFrequency, PlanLineRef } from "./plan-change.js";
import { pence, planLineRef, withPlanChanges } from "./plan-changes.js";
import type { PlanSides } from "./plan-comparison.js";
import { isPositive, isZeroOrMore, spendingLine } from "./plan-draft-parts.js";
import type { PickedLine } from "./plan-draft-parts.js";
import { selectYearPlan, YEAR_PLAN_MONTHS, yearPlanFromMonth } from "./year-plan.js";
import type { YearPlanFacts, YearPlanFigures } from "./year-plan.js";

/** The year being planned: its first and last month. */
export interface NextYear {
  from: BudgetMonth;
  to: BudgetMonth;
}

/** The year after this one, from the Year plan's saved start month, or from January without one. */
export function nextYearOf(startMonth: number | null, thisMonth: BudgetMonth): NextYear {
  const from = yearPlanFromMonth(startMonth ?? 1, thisMonth, 1);
  return { from, to: addBudgetMonths(from, YEAR_PLAN_MONTHS - 1) };
}

/** A budget line the form asks about. */
export interface NextYearLine extends PickedLine {
  key: string;
  category: string;
  /** The whole amount in the first month asked about, or null while it is not set. */
  amount: number | null;
  frequency: PlanFrequency;
  joint: boolean;
  /** Later months when the budget already changes the amount. */
  changes: ReadonlyArray<{ month: BudgetMonth; amount: number }>;
  /** The months of the year the line runs in. */
  from: BudgetMonth;
  to: BudgetMonth;
}

/** A yearly bill, in the months of the year it is due. */
export interface NextYearRenewal extends NextYearLine {
  due: ReadonlyArray<BudgetMonth>;
}

/** A cost paid once, which could happen again a year on. */
export interface NextYearOneOff {
  key: string;
  name: string;
  category: string;
  isEssential: boolean;
  /** At the person's share. */
  amount: number;
  was: BudgetMonth;
  next: BudgetMonth;
}

export interface NextYearRows {
  income: ReadonlyArray<NextYearLine>;
  housing: ReadonlyArray<NextYearLine>;
  groups: ReadonlyArray<{ category: string; lines: ReadonlyArray<NextYearLine> }>;
  renewals: ReadonlyArray<NextYearRenewal>;
  oneOffs: ReadonlyArray<NextYearOneOff>;
  ending: ReadonlyArray<{ key: string; name: string; category: string; month: BudgetMonth }>;
  /** Lines the plan changes already, which the form leaves to those changes. */
  planned: ReadonlyArray<{ key: string; name: string; category: string }>;
}

const keyOf = (ref: PlanLineRef): string => ref.link ?? ref.entryId;

const frequencyOf = ({ frequency }: BudgetEntryItem): PlanFrequency =>
  frequency === "annual" || frequency === "weekly" ? frequency : "monthly";

const later = (a: BudgetMonth, b: BudgetMonth | null | undefined): BudgetMonth =>
  b && b > a ? b : a;
const earlier = (a: BudgetMonth, b: BudgetMonth | null | undefined): BudgetMonth =>
  b && b < a ? b : a;

type PaidOnce = Pick<NextYearOneOff, "name" | "category" | "amount" | "next">;
type Repeat = PaidOnce & { isInPlan: boolean };

const hasSameName = (cost: PaidOnce, other: PaidOnce): boolean =>
  fitBudgetName(cost.name) === fitBudgetName(other.name);
const hasSameAmount = (cost: PaidOnce, other: PaidOnce): boolean => cost.amount === other.amount;
const isUnnamed = ({ name }: PaidOnce): boolean => name.trim() === "";

function withoutRepeat(
  costs: ReadonlyArray<NextYearOneOff>,
  repeats: ReadonlyArray<Repeat>,
): Array<NextYearOneOff> {
  const left = [...repeats];
  let open = [...costs];
  const closestFirst: Array<(cost: PaidOnce, other: Repeat) => boolean> = [
    (cost, other) => hasSameName(cost, other) && hasSameAmount(cost, other),
    hasSameName,
    (cost, other) => isUnnamed(cost) && other.isInPlan && hasSameAmount(cost, other),
  ];
  for (const isRepeat of closestFirst) {
    open = open.filter((cost) => {
      const at = left.findIndex(
        (other) =>
          other.next === cost.next && other.category === cost.category && isRepeat(cost, other),
      );
      if (at >= 0) {
        left.splice(at, 1);
      }
      return at < 0;
    });
  }
  return open;
}

const repeatsIn = (
  lines: ReadonlyArray<BudgetEntryItem>,
  plan: ReadonlyArray<PlanChange>,
): Array<Repeat> => [
  ...lines.flatMap((line) =>
    line.oneOff && !line.isIncome && line.endMonth
      ? [
          {
            name: line.name,
            category: line.category,
            amount: pence(budgetRowWhole(line)),
            next: line.endMonth,
            isInPlan: false,
          },
        ]
      : [],
  ),
  ...plan.flatMap((change) =>
    change.kind === "add" && !change.isIncome && change.startMonth === change.endMonth
      ? [{ ...change, next: change.startMonth, isInPlan: true }]
      : [],
  ),
];

/** What the form asks and shows about the year, read from the budget. */
export function nextYearRows(
  lines: ReadonlyArray<BudgetEntryItem>,
  year: NextYear,
  thisMonth: BudgetMonth,
  plan: ReadonlyArray<PlanChange> = [],
): NextYearRows {
  const income: Array<NextYearLine> = [];
  const housing: Array<NextYearLine> = [];
  const groups = new Map<string, Array<NextYearLine>>();
  const renewals: Array<NextYearRenewal> = [];
  const oneOffs: Array<NextYearOneOff> = [];
  const ending: Array<NextYearRows["ending"][number]> = [];
  const planned: Array<NextYearRows["planned"][number]> = [];
  const inPlan = new Set(plan.map((change) => (change.kind === "add" ? "" : keyOf(change.line))));
  for (const line of lines) {
    const ref = planLineRef(line);
    if (ref === null) {
      continue;
    }
    const key = keyOf(ref);
    const { name, category } = line;
    const isLeftOut = category === SAVINGS_CATEGORY || category === DEBT_CATEGORY;
    if (line.oneOff) {
      const next = line.endMonth ? addBudgetMonths(line.endMonth, YEAR_PLAN_MONTHS) : null;
      if (
        line.endMonth &&
        next !== null &&
        next >= year.from &&
        next <= year.to &&
        !line.isIncome &&
        !isLeftOut &&
        !line.notSet
      ) {
        const { isEssential } = line;
        const amount = pence(budgetRowWhole(line));
        oneOffs.push({ key, name, category, isEssential, amount, was: line.endMonth, next });
      }
      continue;
    }
    if (line.endMonth && line.endMonth >= thisMonth && line.endMonth < year.to) {
      ending.push({ key, name, category, month: line.endMonth });
    }
    const from = later(year.from, line.startMonth);
    const to = earlier(year.to, line.endMonth);
    if (from > to || isLeftOut) {
      continue;
    }
    if (inPlan.has(key)) {
      planned.push({ key, name, category });
      continue;
    }
    const months = Array.from({ length: YEAR_PLAN_MONTHS }, (_, i) =>
      addBudgetMonths(year.from, i),
    );
    const due = months.filter(
      (month) =>
        month >= from && month <= to && line.dueMonths?.includes(Number(month.slice(5))) === true,
    );
    const yearly = line.frequency === "annual" && (line.dueMonths ?? []).length > 0;
    const row: NextYearLine = {
      ref,
      key,
      name,
      category,
      amount: line.notSet ? null : budgetAmountInMonth(line, due[0] ?? from),
      frequency: frequencyOf(line),
      joint: line.ownership === "joint",
      changes: sortedAmountChanges(line.amountChanges ?? []).filter(
        ({ month }) => month > (due[0] ?? from),
      ),
      from,
      to,
    };
    if (line.isIncome) {
      income.push(row);
    } else if (yearly) {
      if (due.length > 0) {
        renewals.push({ ...row, due });
      }
    } else if (line.category === "housing") {
      housing.push(row);
    } else {
      groups.set(category, [...(groups.get(category) ?? []), row]);
    }
  }
  return {
    income,
    housing,
    groups: [...groups]
      .map(([category, rows]) => ({ category, lines: rows }))
      .sort((a, b) => budgetListPosition(a.category) - budgetListPosition(b.category)),
    renewals: renewals.sort((a, b) => (a.due[0] ?? "").localeCompare(b.due[0] ?? "")),
    oneOffs: withoutRepeat(oneOffs, repeatsIn(lines, plan)).sort((a, b) =>
      a.next.localeCompare(b.next),
    ),
    ending: ending.sort((a, b) => a.month.localeCompare(b.month)),
    planned,
  };
}

/** A line that changes: its new amount and the first month it counts. */
export interface NextYearChange {
  amount: number | null;
  from: BudgetMonth | null;
}

/** A percentage more for one budget group. */
export interface NextYearRise {
  percent: number | null;
  from: BudgetMonth | null;
  /** The keys of the lines it counts for. None is ticked for the person. */
  picked: ReadonlyArray<string>;
  /** Something is typed for the percentage that is not one. */
  isUnread?: boolean;
}

export interface NextYearDraft {
  starter: "nextYear";
  year: NextYear;
  thisMonth: BudgetMonth;
  rows: NextYearRows;
  /** What the plan held when the form opened. */
  plan: ReadonlyArray<PlanChange>;
  /** By line. A line that is not here stays the same. A yearly bill has no month to pick. */
  changed: Readonly<Record<string, NextYearChange>>;
  rises: Readonly<Record<string, NextYearRise>>;
  /** The one-off costs that happen again. */
  again: ReadonlyArray<string>;
}

export type NextYearField = "nextYear" | "nextYearNothing";

export interface NextYearWords {
  /** A line's own name, or its category's when it has none. */
  lineName: (line: { name: string; category: string }) => string;
}

/** The form with nothing changed. */
export const emptyNextYearDraft = (
  { lines, thisMonth }: Pick<YearPlanFacts, "lines" | "thisMonth">,
  startMonth: number | null,
  plan: ReadonlyArray<PlanChange> = [],
): NextYearDraft => {
  const year = nextYearOf(startMonth, thisMonth);
  return {
    starter: "nextYear",
    year,
    thisMonth,
    rows: nextYearRows(lines, year, thisMonth, plan),
    plan,
    changed: {},
    rises: {},
    again: [],
  };
};

/** The form on the budget saved now. An answer about a line that has gone counts for nothing. */
export const nextYearOnSaved = (
  draft: NextYearDraft,
  lines: ReadonlyArray<BudgetEntryItem>,
): NextYearDraft => ({
  ...draft,
  rows: nextYearRows(lines, draft.year, draft.thisMonth, draft.plan),
});

const emptyRise: NextYearRise = { percent: null, from: null, picked: [] };

export const nextYearRise = ({ rises }: NextYearDraft, category: string): NextYearRise =>
  rises[category] ?? emptyRise;

const isPercent = (percent: number | null): percent is number =>
  percent !== null && isPositive(pence(percent)) && percent <= MAX_PLAN_PERCENT;

/** Whether a line can take a percentage from a month: it has an amount and still runs then. */
export const takesRise = (line: NextYearLine, from: BudgetMonth | null): boolean =>
  line.amount !== null && (from === null || from <= line.to);

/** One amount before and after a percentage. */
export interface NextYearRisen {
  from: BudgetMonth;
  was: number;
  amount: number;
}

/** The amount a percentage starts from, then each later one, to the penny. Empty until both answers are in. */
export function risenAmounts(
  line: NextYearLine,
  { percent, from }: Pick<NextYearRise, "percent" | "from">,
): Array<NextYearRisen> {
  if (line.amount === null || from === null || !isPercent(percent) || !takesRise(line, from)) {
    return [];
  }
  const was = line.changes.filter(({ month }) => month <= from).at(-1)?.amount ?? line.amount;
  return [
    { from, was },
    ...line.changes
      .filter(({ month }) => month > from)
      .map(({ month, amount }) => ({ from: month, was: amount })),
  ].map((one) => ({ ...one, amount: pence(one.was * (1 + pence(percent) / 100)) }));
}

const askedLines = ({ income, housing }: NextYearRows): Array<NextYearLine> => [
  ...income,
  ...housing,
];

const pickedLines = (
  { lines }: NextYearRows["groups"][number],
  { picked, from }: NextYearRise,
): Array<NextYearLine> =>
  lines.filter((line) => picked.includes(line.key) && takesRise(line, from));

/** One answer to put right, in the form's order. */
export type NextYearProblem =
  | { part: "line"; key: string; field: "amount" | "from" }
  | { part: "rise"; key: string; field: "percent" | "from" | "picked" | "noLine" };

export function nextYearProblems(draft: NextYearDraft): Array<NextYearProblem> {
  const { rows, changed, year } = draft;
  const problems: Array<NextYearProblem> = [];
  const inYear = (month: BudgetMonth | null) =>
    month !== null && month >= year.from && month <= year.to;
  for (const { key, from, to } of askedLines(rows)) {
    const change = changed[key];
    if (change && !isZeroOrMore(change.amount)) {
      problems.push({ part: "line", key, field: "amount" });
    }
    if (change && !(change.from !== null && change.from >= from && change.from <= to)) {
      problems.push({ part: "line", key, field: "from" });
    }
  }
  for (const group of rows.groups) {
    const key = group.category;
    const rise = nextYearRise(draft, key);
    const isTicked = group.lines.some(
      ({ key: line, amount }) => amount !== null && rise.picked.includes(line),
    );
    if (rise.percent === null && !rise.isUnread && rise.from === null && !isTicked) {
      continue;
    }
    if (!isPercent(rise.percent)) {
      problems.push({ part: "rise", key, field: "percent" });
    }
    if (!inYear(rise.from)) {
      problems.push({ part: "rise", key, field: "from" });
    }
    if (pickedLines(group, rise).length === 0) {
      const canTick = group.lines.some((line) => takesRise(line, rise.from));
      problems.push({ part: "rise", key, field: canTick ? "picked" : "noLine" });
    }
  }
  for (const { key } of rows.renewals) {
    const bill = changed[key];
    if (bill && !isZeroOrMore(bill.amount)) {
      problems.push({ part: "line", key, field: "amount" });
    }
  }
  return problems;
}

/** The changes the answers so far stand for. One still to put right is left out. */
export function nextYearChanges(
  draft: NextYearDraft,
  newId: () => string,
  words: NextYearWords,
): Array<PlanChange> {
  const { rows, changed, again } = draft;
  const wrong = new Set(nextYearProblems(draft).map(({ part, key }) => `${part} ${key}`));
  const changeOf = (
    line: NextYearLine,
    from: BudgetMonth,
    to: Extract<PlanChange, { kind: "amount" }>["to"],
  ): PlanChange => ({
    id: newId(),
    kind: "amount",
    line: line.ref,
    lineName: words.lineName(line),
    to,
    fromMonth: from,
    toMonth: null,
  });
  return [
    ...askedLines(rows).flatMap((line) => {
      const { amount = null, from = null } = changed[line.key] ?? {};
      return amount === null || from === null || wrong.has(`line ${line.key}`)
        ? []
        : [changeOf(line, from, { amount: pence(amount), frequency: line.frequency })];
    }),
    ...rows.groups.flatMap((group) => {
      const rise = nextYearRise(draft, group.category);
      const { from, percent } = rise;
      if (from === null || percent === null || wrong.has(`rise ${group.category}`)) {
        return [];
      }
      return pickedLines(group, rise).flatMap((line) => {
        const [risen, ...laterOn] = risenAmounts(line, rise);
        return risen
          ? [
              changeOf(
                line,
                from,
                laterOn.length > 0
                  ? { percent: pence(percent) }
                  : { amount: risen.amount, frequency: line.frequency },
              ),
            ]
          : [];
      });
    }),
    ...rows.renewals.flatMap((line) => {
      const amount = changed[line.key]?.amount ?? null;
      const [first] = line.due;
      return isZeroOrMore(amount) && first
        ? [changeOf(line, first, { amount: pence(amount), frequency: line.frequency })]
        : [];
    }),
    ...rows.oneOffs.flatMap((cost) =>
      again.includes(cost.key)
        ? [
            spendingLine({
              id: newId(),
              name: fitBudgetName(words.lineName(cost)),
              category: cost.category,
              isEssential: cost.isEssential,
              amount: cost.amount,
              startMonth: cost.next,
              endMonth: cost.next,
            }),
          ]
        : [],
    ),
  ];
}

/** Whether the form can be used: every answer is right and at least one thing changes. */
export function nextYearFields(draft: NextYearDraft): Array<NextYearField> {
  if (nextYearProblems(draft).length > 0) {
    return ["nextYear"];
  }
  const changes = nextYearChanges(draft, () => "", { lineName: ({ name }) => name });
  return changes.length === 0 ? ["nextYearNothing"] : [];
}

export interface NextYearTotals extends YearPlanFigures {
  shortMonths: number;
}

/** The year's totals with and without the changes. Null while a figure either needs is not set. */
export function nextYearTotals(
  { lines, savings, thisMonth }: YearPlanFacts,
  changes: ReadonlyArray<PlanChange>,
  { from }: NextYear,
): PlanSides<NextYearTotals> | null {
  const run = (rows: ReadonlyArray<BudgetEntryItem>, hasIncome?: boolean) =>
    selectYearPlan({ lines: rows, fromMonth: from, thisMonth, savings, hasIncome });
  const planned = withPlanChanges(lines, changes).lines;
  const hasIncome = run(lines).hasIncome || run(planned).hasIncome;
  const side = (rows: ReadonlyArray<BudgetEntryItem>): NextYearTotals | null => {
    const { totals, shortMonths } = run(rows, hasIncome);
    return isFigureKnown(totals) ? { ...totals.value, shortMonths } : null;
  };
  const [yours, withPlan] = [side(lines), side(planned)];
  return yours && withPlan ? { yours, withPlan } : null;
}
