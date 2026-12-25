import type { PlanDto } from "@flump/api-contract";
import { budgetMonthLabel } from "@flump/copy/budget";
import { categoryLabel } from "@flump/copy/budgetShared";
import { isSavingsCategory } from "@flump/finance-engine";
import { addBudgetMonths, isBudgetMonth } from "@flump/finance-engine/budget-dates";
import {
  fitsTry,
  isHomeLine,
  PLAN_MONTHS_AHEAD,
  planLineFor,
  planLineRef,
} from "@flump/finance-engine/plans";
import type {
  NextYearDraft,
  NextYearProblem,
  PickedLine,
  PlanChange,
  PlanDraftField,
  PlanLineRef,
  PlanStarter,
  PlanTry,
  YearPlanFacts,
} from "@flump/finance-engine/plans";

const LONGEST_LINE_NAME = 120;

type LineStarter = Exclude<PlanStarter, "bigCost" | "addLine" | "haveChild">;

export function linesForStarter(facts: YearPlanFacts, starter: LineStarter): Array<PickedLine> {
  return pickedLines(facts, (line) =>
    starter === "moveHome"
      ? isHomeLine(line)
      : starter === "lowerPay" ||
          starter === "newPay" ||
          starter === "selfEmployed" ||
          starter === "incomeStopped"
        ? line.isIncome && !(starter !== "incomeStopped" && line.oneOff)
        : starter !== "costUp" || (!line.isIncome && !isSavingsCategory(line.category)),
  );
}

function pickedLines(
  { lines, thisMonth }: YearPlanFacts,
  fits: (line: YearPlanFacts["lines"][number]) => boolean,
): Array<PickedLine> {
  return lines.flatMap((line) => {
    const ref = planLineRef(line);
    const ended = line.endMonth != null && line.endMonth < thisMonth;
    return ref && !ended && fits(line)
      ? [
          {
            ref,
            name: (line.name.trim() || categoryLabel(line.category)).slice(0, LONGEST_LINE_NAME),
          },
        ]
      : [];
  });
}

export function linesForTry(
  facts: YearPlanFacts,
  accounts: Parameters<typeof fitsTry>[2],
  option: PlanTry,
): Array<PickedLine> {
  return pickedLines(facts, (line) => fitsTry(line, option, accounts));
}

export const lineKey = (ref: PlanLineRef): string => ref.link ?? ref.entryId;

export function lineFrequency({ lines }: YearPlanFacts, ref: PlanLineRef) {
  const frequency = planLineFor(lines, ref)?.frequency;
  return frequency === "annual" || frequency === "weekly" ? frequency : "monthly";
}

export const isOneOffLine = ({ lines }: YearPlanFacts, ref: PlanLineRef | undefined): boolean =>
  ref !== undefined && planLineFor(lines, ref)?.oneOff === true;

export function planMonthOptions(thisMonth: string, saved: string | null) {
  const months = Array.from({ length: PLAN_MONTHS_AHEAD }, (_, i) => addBudgetMonths(thisMonth, i));
  if (saved !== null && isBudgetMonth(saved) && !months.includes(saved)) {
    months.push(saved);
    months.sort();
  }
  return months.map((value) => ({ value, label: budgetMonthLabel(value) }));
}

export const planMonthsBetween = (from: string, to: string) =>
  planMonthOptions(from, null).filter(({ value }) => value <= to);

export function nextYearFieldId(
  { rows }: Pick<NextYearDraft, "rows">,
  { part, key, field }: NextYearProblem,
): string {
  const place =
    part === "line" ? key : `group-${rows.groups.findIndex(({ category }) => category === key)}`;
  const answerToChange = field === "noLine" ? "from" : field;
  return `plan-next-${place}-${answerToChange}`;
}

export const planChangesOf = ({ changes }: Pick<PlanDto, "changes">): Array<PlanChange> => changes;

const inKeyOrder = (_key: string, value: unknown) =>
  typeof value === "object" && value !== null && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)))
    : value;

export const samePlanChanges = (
  a: ReadonlyArray<PlanChange>,
  b: ReadonlyArray<PlanChange>,
): boolean => JSON.stringify(a, inKeyOrder) === JSON.stringify(b, inKeyOrder);

const FIRST_CHOICE: Partial<Record<PlanDraftField, string>> = {
  way: "once",
  newPayBy: "hours",
  profitBy: "same",
  homeWay: "rent",
  place: "ENGLAND_NI",
  firstTime: "yes",
  payBy: "payment",
  whose: "mine",
  benefit: "yes",
};

export const planFieldId = (field: PlanDraftField): string => `plan-change-${field}`;

export const planFocusId = (field: PlanDraftField): string => {
  const choice = FIRST_CHOICE[field];
  return choice ? `${planFieldId(field)}-${choice}` : planFieldId(field);
};
